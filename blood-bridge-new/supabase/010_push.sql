create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100)
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to service_role;

create function public.save_push(push_endpoint text, push_p256dh text, push_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  insert into public.push_subscriptions values (push_endpoint, auth.uid(), push_p256dh, push_auth)
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
create function public.remove_push(push_endpoint text) returns void language sql security definer set search_path = '' as
$$ delete from public.push_subscriptions where endpoint = push_endpoint and user_id = auth.uid() $$;
revoke execute on function public.save_push(text, text, text), public.remove_push(text) from public, anon, authenticated;
grant execute on function public.save_push(text, text, text), public.remove_push(text) to authenticated;
