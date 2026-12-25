alter table public.profiles
  add column notify_matches boolean not null default true,
  add column notify_accepted boolean not null default true;
grant update (notify_matches, notify_accepted) on public.profiles to authenticated;

create or replace function public.notify_donors() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, request_id, kind, about)
  select m.donor_id, new.id, 'match', m.donor_id from public.donor_matches(new.id) m
  join public.profiles p on p.id = m.donor_id and p.notify_matches
  order by m.km nulls last limit 10
  on conflict do nothing;
  return new;
end $$;

create or replace function public.notify_requester() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, request_id, kind, about)
  select r.requester_id, r.id, 'accepted', new.donor_id from public.blood_requests r
  join public.profiles p on p.id = r.requester_id and p.notify_accepted
  where r.id = new.request_id
  on conflict do nothing;
  return new;
end $$;

create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  if public.my_role() = 'admin' and (select count(*) from public.profiles where role = 'admin') = 1 then
    raise exception 'You are the only admin, so this account cannot be deleted';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
