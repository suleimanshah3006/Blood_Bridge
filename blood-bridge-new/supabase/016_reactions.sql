alter table public.profiles add column nickname text check (char_length(nickname) <= 40),
  add column bio text check (char_length(bio) <= 300);
grant update (nickname, bio) on public.profiles to authenticated;
alter table public.posts add column allow_save boolean not null default true;
grant insert (allow_save) on public.posts to authenticated;
alter table public.likes add column reaction text not null default 'care'
  check (reaction in ('dua','care','blood','strength','hope'));
create table public.shares (
  user_id uuid references auth.users on delete cascade,
  post_id uuid references public.posts on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id));
alter table public.shares enable row level security;
revoke all on public.shares from anon, authenticated;

create function public.check_save() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.posts where id = new.post_id and (allow_save or author_id = new.user_id)) then
    raise exception 'The owner does not allow saving this post'; end if;
  return new;
end $$;
create trigger save_allowed before insert on public.saved for each row execute function public.check_save();

create function public.react(post uuid, kind text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see(post) then raise exception 'This post is not available'; end if;
  delete from public.likes where post_id = post and user_id = auth.uid() and reaction = kind;
  if not found then
    insert into public.likes (post_id, user_id, reaction) values (post, auth.uid(), kind)
    on conflict (post_id, user_id) do update set reaction = excluded.reaction;
  end if;
end $$;
create function public.post_extras(ids uuid[]) returns table (id uuid, reactions jsonb, mine_reaction text, comments bigint, allow_save boolean, saved boolean, shared boolean)
language sql stable security definer set search_path = '' as $$
  select t.id,
    coalesce((select jsonb_object_agg(r.reaction, r.n) from (select reaction, count(*) n from public.likes where post_id = t.id group by reaction) r), '{}'),
    (select reaction from public.likes where post_id = t.id and user_id = auth.uid()),
    (select count(*) from public.comments c where c.post_id = t.id and not public.is_blocked(c.author_id)),
    t.allow_save,
    exists (select 1 from public.saved where post_id = t.id and user_id = auth.uid()),
    exists (select 1 from public.shares where post_id = t.id and user_id = auth.uid())
  from public.posts t where t.id = any(ids[1:50]) and public.can_see(t.id) $$;
create function public.toggle_share(post uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shares where post_id = post and user_id = auth.uid();
  if found then return; end if;
  if not public.can_see(post) or not exists (select 1 from public.posts where id = post and allow_save and author_id <> auth.uid()) then
    raise exception 'The owner does not allow saving this post'; end if;
  insert into public.shares (user_id, post_id) values (auth.uid(), post);
end $$;
create function public.my_shared() returns table (id uuid, body text, author text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.body, p.full_name from public.shares s join public.posts t on t.id = s.post_id
  join public.profiles p on p.id = t.author_id
  where s.user_id = auth.uid() and t.allow_save and public.can_see(t.id) order by s.created_at desc limit 50 $$;
revoke execute on function public.check_save(), public.react(uuid, text), public.post_extras(uuid[]), public.toggle_share(uuid), public.my_shared() from public, anon, authenticated;
grant execute on function public.react(uuid, text), public.post_extras(uuid[]), public.toggle_share(uuid), public.my_shared() to authenticated;
