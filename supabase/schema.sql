-- Blood Bridge database. Run in Supabase: SQL Editor > New query > paste > Run.

create type blood_group as enum ('A+','A-','B+','B-','AB+','AB-','O+','O-');
create type request_status as enum ('open','fulfilled','closed');
create type response_status as enum ('accepted','declined','donated');

-- Public profile: name, blood group and approximate area only.
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  role text not null default 'member' check (role in ('member','medical_team','admin')),
  blood_group blood_group,
  area text,
  lat double precision,
  lng double precision,
  is_donor boolean not null default false,
  available boolean not null default true,
  tested_on date,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- Phone numbers live in their own table, hidden until a donor accepts a request.
create table contacts (
  user_id uuid primary key references profiles on delete cascade,
  phone text not null
);

create table requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references profiles on delete cascade,
  blood_group blood_group not null,
  units int not null default 1 check (units between 1 and 10),
  hospital text not null,
  area text,
  lat double precision,
  lng double precision,
  urgency text not null default 'today' check (urgency in ('urgent','today','this_week')),
  details text,
  photo_path text,               -- file in the private "request-photos" storage bucket
  status request_status not null default 'open',
  created_at timestamptz not null default now()
);

create table responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests on delete cascade,
  donor_id uuid not null references profiles on delete cascade,
  status response_status not null default 'accepted',
  created_at timestamptz not null default now(),
  unique (request_id, donor_id)
);

-- Donation counts come only from confirmed donations.
create table donations (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references profiles on delete cascade,
  request_id uuid references requests on delete set null,
  donated_on date not null default current_date,
  confirmed_by uuid not null references profiles
);

create table stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references profiles on delete cascade,
  body text not null check (char_length(body) <= 1500),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create view donor_stats as
  select donor_id, count(*)::int as times_donated, max(donated_on) as last_donated_on
  from donations group by donor_id;

-- Keep stored locations approximate (about 1 km) so nobody can be tracked to a home.
create function round_location() returns trigger language plpgsql as $$
begin
  new.lat := round(new.lat::numeric, 2);
  new.lng := round(new.lng::numeric, 2);
  return new;
end $$;
create trigger profiles_round before insert or update on profiles
  for each row execute function round_location();

-- Row Level Security
alter table profiles  enable row level security;
alter table contacts  enable row level security;
alter table requests  enable row level security;
alter table responses enable row level security;
alter table donations enable row level security;
alter table stories   enable row level security;

create policy "profiles readable by members" on profiles for select to authenticated using (true);
create policy "own profile insert" on profiles for insert to authenticated with check (id = auth.uid());
create policy "own profile update" on profiles for update to authenticated using (id = auth.uid());
-- Users cannot change their own role or verified flag.
revoke update on profiles from authenticated;
grant update (full_name, blood_group, area, lat, lng, is_donor, available, tested_on)
  on profiles to authenticated;

create policy "own contact" on contacts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "contact shared after accept" on contacts for select to authenticated using (
  exists (
    select 1 from responses r join requests q on q.id = r.request_id
    where r.status in ('accepted','donated')
      and ((q.patient_id = auth.uid() and r.donor_id = contacts.user_id)
        or (r.donor_id = auth.uid() and q.patient_id = contacts.user_id))
  )
);

create policy "requests readable by members" on requests for select to authenticated using (true);
create policy "own request insert" on requests for insert to authenticated with check (patient_id = auth.uid());
create policy "own request update" on requests for update to authenticated using (patient_id = auth.uid());

create policy "responses visible to donor and patient" on responses for select to authenticated using (
  donor_id = auth.uid()
  or exists (select 1 from requests q where q.id = request_id and q.patient_id = auth.uid())
);
create policy "donor responds" on responses for insert to authenticated
  with check (donor_id = auth.uid() and status in ('accepted','declined'));
create policy "donor changes response" on responses for update to authenticated
  using (donor_id = auth.uid()) with check (status in ('accepted','declined'));

create policy "donations readable by members" on donations for select to authenticated using (true);
-- No insert policy: donations are only created by confirm_donation() below.

create policy "approved stories public" on stories for select using (approved or author_id = auth.uid());
create policy "own story insert" on stories for insert to authenticated with check (author_id = auth.uid());

-- Confirm a donation: the patient, or a verified medical team, confirms it happened.
create function confirm_donation(p_response uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r responses; q requests;
begin
  select * into r from responses where id = p_response and status = 'accepted';
  if not found then raise exception 'No accepted response found'; end if;
  select * into q from requests where id = r.request_id;
  if not (q.patient_id = auth.uid() or exists (
      select 1 from profiles where id = auth.uid() and verified and role in ('medical_team','admin'))) then
    raise exception 'Not allowed';
  end if;
  insert into donations (donor_id, request_id, confirmed_by) values (r.donor_id, r.request_id, auth.uid());
  update responses set status = 'donated' where id = p_response;
end $$;

-- Nearest eligible donors for one request (only the patient can call it).
-- Eligibility gap is 90 days. Confirm the correct gap with a local blood bank.
create function nearby_donors(p_request uuid, p_km double precision default 25)
returns table (donor_id uuid, distance_km double precision)
language sql security definer set search_path = public as $$
  select d.id,
    6371 * 2 * asin(sqrt(
      power(sin(radians(d.lat - q.lat) / 2), 2) +
      cos(radians(q.lat)) * cos(radians(d.lat)) * power(sin(radians(d.lng - q.lng) / 2), 2)
    )) as distance_km
  from requests q
  join profiles d on d.is_donor and d.available and d.blood_group = q.blood_group
  where q.id = p_request and q.patient_id = auth.uid()
    and d.id <> q.patient_id and d.lat is not null and q.lat is not null
    and not exists (select 1 from donations x where x.donor_id = d.id and x.donated_on > current_date - 90)
  order by distance_km
  limit 50
$$ ;
