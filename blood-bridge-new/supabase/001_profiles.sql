create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  phone text check (char_length(phone) <= 20),
  blood_group text not null default 'Not tested'
    check (blood_group in ('Not tested','A+','A-','B+','B-','AB+','AB-','O+','O-')),
  area text check (char_length(area) <= 100),
  date_of_birth date check (date_of_birth >= '1900-01-01'),
  weight_kg numeric(5,1) check (weight_kg between 20 and 300),
  last_donation_date date,
  available boolean not null default false,
  donation_count int not null default 0 check (donation_count >= 0),
  role text not null default 'member' check (role in ('member','medical','admin'))
);

alter table public.profiles enable row level security;

-- Users may read their own row and change only the listed columns. No insert or delete.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, blood_group, area, date_of_birth, weight_kg, last_donation_date, available)
  on public.profiles to authenticated;

create policy "read own profile" on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
