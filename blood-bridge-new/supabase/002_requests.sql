create table public.blood_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references auth.users on delete cascade,
  blood_group text not null check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  units int not null check (units between 1 and 10),
  hospital text not null check (char_length(btrim(hospital)) between 2 and 120),
  area text not null check (char_length(btrim(area)) between 2 and 100),
  needed_by timestamptz not null,
  contact text not null check (char_length(btrim(contact)) between 6 and 20),
  note text check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending','verified','fulfilled','cancelled')),
  verified_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
alter table public.blood_requests enable row level security;

create function public.my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() $$;

revoke all on public.blood_requests from anon, authenticated;
grant select on public.blood_requests to authenticated;
grant insert (blood_group, units, hospital, area, needed_by, contact, note) on public.blood_requests to authenticated;

create policy "read own or medical" on public.blood_requests for select to authenticated
  using (requester_id = auth.uid() or public.my_role() = 'medical');
create policy "create own" on public.blood_requests for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and needed_by > now());

-- The only information the public can see: no contact, note or requester.
create function public.public_requests()
returns table (id uuid, blood_group text, units int, hospital text, area text, needed_by timestamptz)
language sql stable security definer set search_path = '' as
$$ select id, blood_group, units, hospital, area, needed_by from public.blood_requests
   where status = 'verified' and needed_by > now() order by needed_by limit 50 $$;

create function public.cancel_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.blood_requests set status = 'cancelled'
  where id = request_id and requester_id = auth.uid() and status in ('pending','verified');
  if not found then raise exception 'Cannot cancel this request'; end if;
end $$;

create function public.review_request(request_id uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'medical' then raise exception 'Medical team only'; end if;
  update public.blood_requests set status = new_status, verified_by = auth.uid()
  where id = request_id and (
    (status = 'pending' and new_status = 'verified' and needed_by > now()) or
    (status = 'verified' and new_status = 'fulfilled') or
    (status = 'pending' and new_status = 'cancelled'));
  if not found then raise exception 'This change is not allowed'; end if;
end $$;

create function public.set_medical(target_email text, is_medical boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Admin only'; end if;
  update public.profiles set role = case when is_medical then 'medical' else 'member' end
  where role <> 'admin' and id = (select id from auth.users where lower(email) = lower(btrim(target_email)));
  if not found then raise exception 'No member found with that email'; end if;
end $$;

revoke execute on function public.my_role(), public.public_requests(), public.cancel_request(uuid),
  public.review_request(uuid, text), public.set_medical(text, boolean) from public, anon, authenticated;
grant execute on function public.public_requests() to anon, authenticated;
grant execute on function public.my_role(), public.cancel_request(uuid),
  public.review_request(uuid, text), public.set_medical(text, boolean) to authenticated;
