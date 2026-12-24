-- DONOR LIMITS. Placeholders until the medical partner confirms them.
-- Change a number, then run this file again.
create or replace function public.donor_limits()
returns table (min_age int, max_age int, min_weight_kg numeric, days_between int)
language sql stable set search_path = '' as
$$ select 18, 60, 50.0, 120 $$;
revoke execute on function public.donor_limits() from public, anon, authenticated;
