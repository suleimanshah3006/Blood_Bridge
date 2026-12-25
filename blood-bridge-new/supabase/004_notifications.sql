create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  request_id uuid not null references public.blood_requests on delete cascade,
  kind text not null check (kind in ('match','accepted')),
  about uuid not null references auth.users on delete cascade,  -- the donor
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, request_id, kind, about)  -- no duplicates
);
create table public.donations (
  request_id uuid references public.blood_requests on delete cascade,
  donor_id uuid references auth.users on delete cascade,
  confirmed_by uuid references auth.users on delete set null,
  confirmed_at timestamptz not null default now(),
  primary key (request_id, donor_id)  -- counted once
);
alter table public.notifications enable row level security;
alter table public.donations enable row level security;
revoke all on public.notifications, public.donations from anon, authenticated;  -- functions only

create function public.notify_donors() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, request_id, kind, about)
  select donor_id, new.id, 'match', donor_id from public.donor_matches(new.id) order by km nulls last limit 10
  on conflict do nothing;
  return new;
end $$;
create trigger on_request_verified after update of status on public.blood_requests
  for each row when (new.status = 'verified' and old.status = 'pending') execute function public.notify_donors();

create function public.notify_requester() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, request_id, kind, about)
  select requester_id, id, 'accepted', new.donor_id from public.blood_requests where id = new.request_id
  on conflict do nothing;
  return new;
end $$;
create trigger on_donor_accept after insert or update of status on public.donor_responses
  for each row when (new.status = 'accepted') execute function public.notify_requester();

-- Alerts for open requests only.
create function public.my_notifications()
returns table (id uuid, kind text, request_id uuid, blood_group text, units int, hospital text, area text,
  needed_by timestamptz, donor_name text, response text, unread boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.kind, r.id, r.blood_group, r.units, r.hospital, r.area, r.needed_by,
    case when n.kind = 'accepted' then p.full_name end, d.status, n.read_at is null
  from public.notifications n
  join public.blood_requests r on r.id = n.request_id and r.status = 'verified' and r.needed_by > now()
  left join public.donor_responses d on d.request_id = n.request_id and d.donor_id = n.about
  left join public.profiles p on p.id = n.about
  where n.user_id = auth.uid() and (
    (n.kind = 'accepted' and d.status = 'accepted') or
    (n.kind = 'match' and exists (select 1 from public.donor_matches(r.id) m where m.donor_id = auth.uid())))
  order by n.created_at desc
$$;

create function public.mark_read(ids uuid[]) returns void language sql security definer set search_path = '' as
$$ update public.notifications set read_at = now() where id = any(ids) and user_id = auth.uid() and read_at is null $$;

create function public.medical_accepted(req uuid)
returns table (donor_id uuid, full_name text, phone text, confirmed boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  return query select d.donor_id, p.full_name, p.phone, c.donor_id is not null
    from public.donor_responses d
    join public.profiles p on p.id = d.donor_id
    left join public.donations c on c.request_id = d.request_id and c.donor_id = d.donor_id
    where d.request_id = req and d.status = 'accepted';
end $$;

create function public.confirm_donation(req uuid, donor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  if donor = auth.uid() then raise exception 'Another medical user must confirm your donation'; end if;
  if not exists (select 1 from public.donor_responses d join public.blood_requests r on r.id = d.request_id
      where d.request_id = req and d.donor_id = donor and d.status = 'accepted' and r.status = 'verified') then
    raise exception 'This donor has not accepted an open request';
  end if;
  insert into public.donations (request_id, donor_id, confirmed_by) values (req, donor, auth.uid())
  on conflict do nothing;
  if found then
    update public.profiles set donation_count = donation_count + 1,
      last_donation_date = (now() at time zone 'Asia/Dhaka')::date where id = donor;
  end if;
end $$;

revoke execute on function public.notify_donors(), public.notify_requester(), public.my_notifications(),
  public.mark_read(uuid[]), public.medical_accepted(uuid), public.confirm_donation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.my_notifications(), public.mark_read(uuid[]),
  public.medical_accepted(uuid), public.confirm_donation(uuid, uuid) to authenticated;

-- Alert donors for requests verified before this file was run.
insert into public.notifications (user_id, request_id, kind, about)
select m.donor_id, r.id, 'match', m.donor_id from public.blood_requests r
cross join lateral (select donor_id from public.donor_matches(r.id) order by km nulls last limit 10) m
on conflict do nothing;
