alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('member','volunteer','medical','admin'));

create table public.people (  -- people without a smartphone
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  phone text check (char_length(phone) <= 20),
  area text references public.areas,
  blood_group text not null default 'Not tested' check (blood_group in ('Not tested','A+','A-','B+','B-','AB+','AB-','O+','O-')),
  consent boolean not null check (consent),
  consent_at timestamptz not null default now()
);
create table public.test_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  person_id uuid references public.people on delete cascade,
  status text not null default 'requested' check (status in ('requested','done','cancelled')),
  result text,
  created_at timestamptz not null default now(),
  check (num_nonnulls(user_id, person_id) = 1)
);
create unique index one_open_user_test on public.test_requests (user_id) where status = 'requested';
create unique index one_open_person_test on public.test_requests (person_id) where status = 'requested';
alter table public.blood_requests add column person_id uuid references public.people on delete set null;

-- Who changed what and when. No personal values are copied here.
create table public.change_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  changed_by uuid,
  table_name text not null,
  row_id uuid not null,
  action text not null,
  fields text
);
create function public.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
        o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
begin
  insert into public.change_log (changed_by, table_name, row_id, action, fields)
  values (auth.uid(), tg_table_name, (coalesce(n, o)->>'id')::uuid, lower(tg_op),
    case when tg_op = 'UPDATE' then (select string_agg(key, ', ') from jsonb_each(n) where value is distinct from o->key) end);
  return null;
end $$;
create trigger log_people after insert or update or delete on public.people for each row execute function public.log_change();
create trigger log_tests after insert or update or delete on public.test_requests for each row execute function public.log_change();
create trigger log_requests after insert or update or delete on public.blood_requests for each row execute function public.log_change();

create function public.cancel_person_requests() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.blood_requests set status = 'cancelled' where person_id = old.id and status in ('pending','verified');
  return old;
end $$;
create trigger person_removed before delete on public.people for each row execute function public.cancel_person_requests();

alter table public.people enable row level security;
alter table public.test_requests enable row level security;
alter table public.change_log enable row level security;
revoke all on public.people, public.test_requests, public.change_log from anon, authenticated;
grant select, delete on public.people to authenticated;
grant insert (name, phone, area, consent), update (name, phone, area) on public.people to authenticated;
create policy "own registered people" on public.people for all to authenticated
  using (volunteer_id = auth.uid() and public.my_role() = 'volunteer')
  with check (volunteer_id = auth.uid() and public.my_role() = 'volunteer');

grant insert (person_id) on public.blood_requests to authenticated;
drop policy "create own" on public.blood_requests;
create policy "create own" on public.blood_requests for insert to authenticated with check (
  requester_id = auth.uid() and status = 'pending' and needed_by > now() and (person_id is null or
    (public.my_role() = 'volunteer' and exists (select 1 from public.people p where p.id = person_id and p.volunteer_id = auth.uid()))));

create function public.owns_person(person uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select public.my_role() = 'volunteer' and exists (select 1 from public.people where id = person and volunteer_id = auth.uid()) $$;

create function public.request_test(person uuid default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  if person is null then
    if not exists (select 1 from public.profiles where id = auth.uid() and blood_group = 'Not tested') then
      raise exception 'Your blood group is already recorded'; end if;
    insert into public.test_requests (user_id) values (auth.uid());
  else
    if not public.owns_person(person) then raise exception 'Not your registered person'; end if;
    insert into public.test_requests (person_id) values (person);
  end if;
exception when unique_violation then raise exception 'A test is already requested';
end $$;

create function public.cancel_test(test uuid) returns void language sql security definer set search_path = '' as $$
  update public.test_requests set status = 'cancelled'
  where id = test and status = 'requested' and (user_id = auth.uid() or public.owns_person(person_id))
$$;

create function public.my_tests() returns table (id uuid, person_id uuid, status text, result text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.person_id, t.status, t.result from public.test_requests t
  where t.user_id = auth.uid() or public.owns_person(t.person_id) order by t.created_at desc
$$;

create function public.medical_tests() returns table (id uuid, name text, phone text, area text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  return query select t.id, coalesce(p.full_name, x.name), coalesce(p.phone, x.phone, v.phone), coalesce(p.area, x.area)
    from public.test_requests t
    left join public.profiles p on p.id = t.user_id
    left join public.people x on x.id = t.person_id
    left join public.profiles v on v.id = x.volunteer_id
    where t.status = 'requested' order by t.created_at;
end $$;

create function public.record_result(test uuid, group_found text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.test_requests;
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  if group_found is null or group_found not in ('A+','A-','B+','B-','AB+','AB-','O+','O-') then raise exception 'Choose a blood group'; end if;
  update public.test_requests set status = 'done', result = group_found
  where id = test and status = 'requested' and user_id is distinct from auth.uid() returning * into t;
  if not found then raise exception 'This test cannot be recorded by you'; end if;
  update public.profiles set blood_group = group_found where id = t.user_id;
  update public.people set blood_group = group_found where id = t.person_id;
end $$;

create function public.set_volunteer(target_email text, is_volunteer boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Admin only'; end if;
  update public.profiles set role = case when is_volunteer then 'volunteer' else 'member' end
  where role = case when is_volunteer then 'member' else 'volunteer' end
    and id = (select id from auth.users where lower(email) = lower(btrim(target_email)));
  if not found then raise exception 'No suitable account found with that email'; end if;
end $$;

create function public.recent_changes() returns table (at timestamptz, who text, table_name text, action text, fields text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Admin only'; end if;
  return query select c.at, p.full_name, c.table_name, c.action, c.fields
    from public.change_log c left join public.profiles p on p.id = c.changed_by order by c.id desc limit 50;
end $$;

revoke execute on function public.log_change(), public.cancel_person_requests(), public.owns_person(uuid), public.request_test(uuid),
  public.cancel_test(uuid), public.my_tests(), public.medical_tests(), public.record_result(uuid, text),
  public.set_volunteer(text, boolean), public.recent_changes() from public, anon, authenticated;
grant execute on function public.owns_person(uuid), public.request_test(uuid), public.cancel_test(uuid), public.my_tests(),
  public.medical_tests(), public.record_result(uuid, text), public.set_volunteer(text, boolean), public.recent_changes() to authenticated;
