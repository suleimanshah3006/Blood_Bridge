create table public.post_prefs (
  user_id uuid references auth.users on delete cascade,
  post_id uuid references public.posts on delete cascade,
  interested boolean,
  notify boolean not null default false,
  seen_at timestamptz not null default now(),
  primary key (user_id, post_id));
alter table public.post_prefs enable row level security;
revoke all on public.post_prefs from anon, authenticated;

create function public.post_meta(ids uuid[]) returns table (id uuid, author text, verified boolean, body text, created_at timestamptz,
  mine boolean, interested boolean, notify boolean, shares bigint)
language sql stable security definer set search_path = '' as $$
  select t.id, p.full_name, p.role in ('medical','admin'), t.body, t.created_at, t.author_id = auth.uid(), x.interested, coalesce(x.notify, false),
    case when t.author_id = auth.uid() then (select count(*) from public.shares s where s.post_id = t.id) end
  from public.posts t join public.profiles p on p.id = t.author_id
  left join public.post_prefs x on x.post_id = t.id and x.user_id = auth.uid()
  where t.id = any(ids[1:50]) and public.can_see(t.id) $$;
create function public.set_interest(post uuid, wanted boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see(post) then raise exception 'This post is not available'; end if;
  insert into public.post_prefs (user_id, post_id, interested) values (auth.uid(), post, wanted)
  on conflict (user_id, post_id) do update set interested = wanted;
end $$;
create function public.set_post_alert(post uuid, turn_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see(post) then raise exception 'This post is not available'; end if;
  insert into public.post_prefs (user_id, post_id, notify) values (auth.uid(), post, turn_on)
  on conflict (user_id, post_id) do update set notify = turn_on, seen_at = now();
end $$;
create function public.my_post_alerts() returns table (id uuid, body text, fresh bigint)
language sql stable security definer set search_path = '' as $$
  select t.id, t.body, count(*) from public.post_prefs x
  join public.posts t on t.id = x.post_id join public.comments c on c.post_id = t.id
  where x.user_id = auth.uid() and x.notify and c.created_at > x.seen_at and c.author_id <> auth.uid()
    and public.can_see(t.id) and not public.is_blocked(c.author_id)
  group by t.id, t.body $$;
create function public.seen_post(post uuid) returns void language sql security definer set search_path = '' as
$$ update public.post_prefs set seen_at = now() where post_id = post and user_id = auth.uid() $$;

revoke execute on function public.post_meta(uuid[]), public.set_interest(uuid, boolean), public.set_post_alert(uuid, boolean), public.my_post_alerts(), public.seen_post(uuid) from public, anon, authenticated;
grant execute on function public.post_meta(uuid[]), public.set_interest(uuid, boolean), public.set_post_alert(uuid, boolean), public.my_post_alerts(), public.seen_post(uuid) to authenticated;
