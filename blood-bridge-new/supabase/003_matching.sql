-- Run settings.sql first, then this file once.
create table public.areas (name text primary key, lat numeric not null, lng numeric not null);
insert into public.areas values  -- approximate area centres
 ('Cox''s Bazar Sadar',21.45,91.97),('Ramu',21.42,92.10),('Ukhiya',21.23,92.13),('Teknaf',20.86,92.30),
 ('Chakaria',21.77,92.08),('Pekua',21.81,91.98),('Maheshkhali',21.55,91.95),('Kutubdia',21.82,91.86);
alter table public.areas enable row level security;
revoke all on public.areas from anon, authenticated;
grant select on public.areas to anon, authenticated;
create policy "anyone reads areas" on public.areas for select using (true);

create table public.donor_responses (
  request_id uuid references public.blood_requests on delete cascade,
  donor_id uuid references auth.users on delete cascade,
  status text not null check (status in ('accepted','declined')),
  primary key (request_id, donor_id)
);
alter table public.donor_responses enable row level security;
revoke all on public.donor_responses from anon, authenticated;  -- only the functions below use it

create function public.donor_matches(req uuid)
returns table (donor_id uuid, km int)
language sql stable security definer set search_path = '' as $$
  select p.id, round(111 * sqrt((a.lat - b.lat)^2 + ((a.lng - b.lng) * 0.93)^2))::int
  from public.blood_requests r
  cross join public.donor_limits() l
  join public.profiles p on p.id <> r.requester_id
  left join public.areas a on a.name = p.area
  left join public.areas b on b.name = r.area
  where r.id = req and r.status = 'verified' and r.needed_by > now()
    and p.available and nullif(btrim(p.phone), '') is not null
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

-- Donor: requests I match. Contact appears only after I accept.
create function public.my_matches()
returns table (id uuid, blood_group text, units int, hospital text, area text, needed_by timestamptz, km int, response text, contact text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.blood_group, r.units, r.hospital, r.area, r.needed_by, m.km, d.status,
         case when d.status = 'accepted' then r.contact end
  from public.blood_requests r
  cross join lateral public.donor_matches(r.id) m
  left join public.donor_responses d on d.request_id = r.id and d.donor_id = auth.uid()
  where m.donor_id = auth.uid()
  order by m.km nulls last, r.needed_by
$$;

create function public.respond_request(req uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where id = auth.uid() for update;  -- one reply at a time
  if not exists (select 1 from public.donor_matches(req) where donor_id = auth.uid()) then
    raise exception 'This request is not open to you';
  end if;
  if accept and exists (select 1 from public.donor_responses d join public.blood_requests r on r.id = d.request_id
      where d.donor_id = auth.uid() and d.status = 'accepted' and d.request_id <> req
        and r.status = 'verified' and r.needed_by > now()) then
    raise exception 'You already accepted another open request';
  end if;
  insert into public.donor_responses values (req, auth.uid(), case when accept then 'accepted' else 'declined' end)
  on conflict (request_id, donor_id) do update set status = excluded.status;
end $$;

-- Requester: donors who accepted my open requests.
create function public.accepted_donors()
returns table (request_id uuid, full_name text, phone text)
language sql stable security definer set search_path = '' as $$
  select d.request_id, p.full_name, p.phone
  from public.donor_responses d
  join public.blood_requests r on r.id = d.request_id
  join public.profiles p on p.id = d.donor_id
  where r.requester_id = auth.uid() and r.status = 'verified' and r.needed_by > now() and d.status = 'accepted'
$$;

-- Medical team: matching donors, nearest first. Phone only after the donor accepts.
create function public.medical_matches(req uuid)
returns table (full_name text, blood_group text, area text, km int, response text, phone text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  return query
    select p.full_name, p.blood_group, p.area, m.km, d.status, case when d.status = 'accepted' then p.phone end
    from public.donor_matches(req) m
    join public.profiles p on p.id = m.donor_id
    left join public.donor_responses d on d.request_id = req and d.donor_id = m.donor_id
    order by m.km nulls last, p.full_name;
end $$;

revoke execute on function public.donor_matches(uuid), public.my_matches(), public.respond_request(uuid, boolean),
  public.accepted_donors(), public.medical_matches(uuid) from public, anon, authenticated;
grant execute on function public.my_matches(), public.respond_request(uuid, boolean),
  public.accepted_donors(), public.medical_matches(uuid) to authenticated;
