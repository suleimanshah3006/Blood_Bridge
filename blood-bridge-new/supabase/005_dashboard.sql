alter table public.profiles
  add column hidden_cards text[] not null default '{}' check (cardinality(hidden_cards) <= 10),
  add column remind boolean not null default true,
  add column reminder_seen date;  -- the last donation date whose reminder was read
grant update (hidden_cards, remind, reminder_seen) on public.profiles to authenticated;

create function public.my_dashboard()
returns table (total int, last_date date, next_date date, reminder_due boolean, reminder_new boolean, remind boolean, hidden_cards text[])
language sql stable security definer set search_path = '' as $$
  select p.donation_count, p.last_donation_date, p.last_donation_date + l.days_between, x.due,
         x.due and p.reminder_seen is distinct from p.last_donation_date, p.remind, p.hidden_cards
  from public.profiles p cross join public.donor_limits() l
  cross join lateral (select coalesce(p.remind and
    p.last_donation_date + l.days_between <= (now() at time zone 'Asia/Dhaka')::date, false) as due) x
  where p.id = auth.uid()
$$;

create function public.my_donations()
returns table (donated date, hospital text, area text)
language sql stable security definer set search_path = '' as $$
  select (d.confirmed_at at time zone 'Asia/Dhaka')::date, r.hospital, r.area
  from public.donations d join public.blood_requests r on r.id = d.request_id
  where d.donor_id = auth.uid() order by d.confirmed_at desc
$$;

revoke execute on function public.my_dashboard(), public.my_donations() from public, anon, authenticated;
grant execute on function public.my_dashboard(), public.my_donations() to authenticated;
