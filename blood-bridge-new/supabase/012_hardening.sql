-- 1. Medical staff approve donors before they can be matched.
alter table public.profiles add column donor_verified boolean not null default false;

create or replace function public.donor_matches(req uuid)
returns table (donor_id uuid, km int)
language sql stable security definer set search_path = '' as $$
  select p.id, round(111 * sqrt((a.lat - b.lat)^2 + ((a.lng - b.lng) * 0.93)^2))::int
  from public.blood_requests r
  cross join public.donor_limits() l
  join public.profiles p on p.id <> r.requester_id
  left join public.areas a on a.name = p.area
  left join public.areas b on b.name = r.area
  where r.id = req and r.status = 'verified' and r.needed_by > now()
    and p.donor_verified and p.available and nullif(btrim(p.phone), '') is not null
    and p.blood_group = any (case r.blood_group
      when 'O-' then array['O-'] when 'O+' then array['O-','O+']
      when 'A-' then array['O-','A-'] when 'A+' then array['O-','O+','A-','A+']
      when 'B-' then array['O-','B-'] when 'B+' then array['O-','O+','B-','B+']
      when 'AB-' then array['O-','A-','B-','AB-']
      else array['O-','O+','A-','A+','B-','B+','AB-','AB+'] end)
    and extract(year from age(p.date_of_birth)) between l.min_age and l.max_age
    and p.weight_kg >= l.min_weight_kg
    and (p.last_donation_date is null or p.last_donation_date <= current_date - l.days_between)
$$;

create function public.donors_waiting()
returns table (id uuid, full_name text, phone text, blood_group text, area text, date_of_birth date, weight_kg numeric, approved boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  return query select p.id, p.full_name, p.phone, p.blood_group, p.area, p.date_of_birth, p.weight_kg, p.donor_verified
    from public.profiles p where (p.available or p.donor_verified) and p.blood_group <> 'Not tested' and p.id <> auth.uid()
    order by p.donor_verified, p.full_name limit 100;
end $$;

create function public.set_donor_verified(person uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  if person = auth.uid() then raise exception 'Another medical user must approve you'; end if;
  update public.profiles set donor_verified = approve where id = person and (not approve or blood_group <> 'Not tested');
  if not found then raise exception 'This donor cannot be approved'; end if;
end $$;

-- 2. Checked details cannot be changed by the donor.
create function public.protect_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from new.id then return new; end if;
  if new.blood_group is distinct from old.blood_group and (old.donor_verified
      or exists (select 1 from public.test_requests where user_id = new.id and status = 'done')) then
    raise exception 'Your checked blood group can only be changed by the medical team';
  end if;
  if new.last_donation_date is distinct from old.last_donation_date and exists (select 1 from public.donations d
      where d.donor_id = new.id and (new.last_donation_date is null
        or new.last_donation_date < (d.confirmed_at at time zone 'Asia/Dhaka')::date)) then
    raise exception 'The date cannot be earlier than your confirmed donation';
  end if;
  if new.full_name is distinct from old.full_name or new.date_of_birth is distinct from old.date_of_birth then
    new.donor_verified := false;  -- identity changed, check again
  end if;
  return new;
end $$;
create trigger profile_protected before update on public.profiles for each row execute function public.protect_profile();

-- 3. A removed volunteer loses access to other people's requests.
create function public.volunteer_removed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.blood_requests set status = 'cancelled'
  where requester_id = new.id and person_id is not null and status in ('pending','verified');
  return new;
end $$;
create trigger on_volunteer_removed after update of role on public.profiles
  for each row when (old.role = 'volunteer' and new.role <> 'volunteer') execute function public.volunteer_removed();
drop policy "read own or medical" on public.blood_requests;
create policy "read own or medical" on public.blood_requests for select to authenticated using (
  public.my_role() = 'medical' or (requester_id = auth.uid() and (person_id is null or public.my_role() = 'volunteer')));

-- 4. Limits against spam.
create function public.limit_requests() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id = new.requester_id for update;
  if (select count(*) from public.blood_requests where requester_id = new.requester_id
      and status in ('pending','verified') and needed_by > now())
     >= (case when public.my_role() = 'volunteer' then 20 else 3 end) then
    raise exception 'You have too many open requests';
  end if;
  return new;
end $$;
create trigger request_limit before insert on public.blood_requests for each row execute function public.limit_requests();
create function public.limit_posts() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id = new.author_id for update;
  if (select count(*) from public.posts where author_id = new.author_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have reached the daily post limit';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger post_limit before insert on public.posts for each row execute function public.limit_posts();

-- 9. Alert more donors when someone says no, or when medical staff ask.
create function public.notify_next(req uuid, how_many int) returns int language plpgsql security definer set search_path = '' as $$
declare added int;
begin
  insert into public.notifications (user_id, request_id, kind, about)
  select m.donor_id, req, 'match', m.donor_id from public.donor_matches(req) m
  join public.profiles p on p.id = m.donor_id and p.notify_matches
  where not exists (select 1 from public.notifications n where n.request_id = req and n.user_id = m.donor_id and n.kind = 'match')
  order by m.km nulls last limit how_many
  on conflict do nothing;
  get diagnostics added = row_count;
  return added;
end $$;
create function public.donor_declined() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_next(new.request_id, 1);
  return new;
end $$;
create trigger on_donor_decline after insert or update of status on public.donor_responses
  for each row when (new.status = 'declined') execute function public.donor_declined();
create function public.alert_more(req uuid) returns int language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  return public.notify_next(req, 10);
end $$;

-- 10. No self-verification.
create function public.no_self_verify() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.requester_id = auth.uid() then raise exception 'Another medical user must verify your request'; end if;
  return new;
end $$;
create trigger no_self_verify before update of status on public.blood_requests
  for each row when (new.status = 'verified' and old.status = 'pending') execute function public.no_self_verify();

-- 11. Admin can dismiss reports.
create function public.dismiss_reports(post uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Admin only'; end if;
  delete from public.reports where post_id = post;
end $$;

revoke execute on function public.donors_waiting(), public.set_donor_verified(uuid, boolean), public.protect_profile(),
  public.volunteer_removed(), public.limit_requests(), public.limit_posts(), public.notify_next(uuid, int),
  public.donor_declined(), public.alert_more(uuid), public.no_self_verify(), public.dismiss_reports(uuid) from public, anon, authenticated;
grant execute on function public.donors_waiting(), public.set_donor_verified(uuid, boolean),
  public.alert_more(uuid), public.dismiss_reports(uuid) to authenticated;
