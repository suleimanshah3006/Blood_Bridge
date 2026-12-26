create table public.likes (
  post_id uuid references public.posts on delete cascade,
  user_id uuid references auth.users on delete cascade,
  primary key (post_id, user_id));
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  author_id uuid not null references auth.users on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now());
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users on delete cascade,
  recipient_id uuid not null references auth.users on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz);
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.messages enable row level security;
revoke all on public.likes, public.comments, public.messages from anon, authenticated;  -- functions only

create function public.is_blocked(person uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.blocks where (blocker_id = auth.uid() and blocked_id = person) or (blocker_id = person and blocked_id = auth.uid())) $$;
create function public.can_see(post uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select auth.uid() is not null and exists (select 1 from public.posts t where t.id = post
   and (t.kind = 'post' or t.approved or t.author_id = auth.uid()) and not public.is_blocked(t.author_id)) $$;

create function public.post_stats(ids uuid[]) returns table (id uuid, likes bigint, liked boolean, comments bigint)
language sql stable security definer set search_path = '' as $$
  select i, (select count(*) from public.likes l where l.post_id = i),
    exists (select 1 from public.likes l where l.post_id = i and l.user_id = auth.uid()),
    (select count(*) from public.comments c where c.post_id = i and not public.is_blocked(c.author_id))
  from unnest(ids[1:50]) i where public.can_see(i) $$;
create function public.toggle_like(post uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see(post) then raise exception 'This post is not available'; end if;
  delete from public.likes where post_id = post and user_id = auth.uid();
  if not found then insert into public.likes values (post, auth.uid()) on conflict do nothing; end if;
end $$;
create function public.comments_of(post uuid) returns table (id uuid, author text, body text, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, p.full_name, c.body, c.author_id = auth.uid() from public.comments c join public.profiles p on p.id = c.author_id
  where c.post_id = post and public.can_see(post) and not public.is_blocked(c.author_id) order by c.created_at limit 100 $$;
create function public.add_comment(post uuid, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see(post) then raise exception 'This post is not available'; end if;
  if (select count(*) from public.comments where author_id = auth.uid() and created_at > now() - interval '1 day') >= 50 then
    raise exception 'You have reached the daily comment limit'; end if;
  insert into public.comments (post_id, author_id, body) values (post, auth.uid(), btrim(words));
end $$;
create function public.delete_comment(comment uuid) returns void language sql security definer set search_path = '' as
$$ delete from public.comments where id = comment and (author_id = auth.uid() or public.my_role() = 'admin') $$;

-- A chat can start only from a post you can see. After that both sides can reply.
create function public.send_message(words text, person uuid default null, post uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid := person;
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  if post is not null then
    select author_id into target from public.posts where id = post and public.can_see(id);
  elsif not exists (select 1 from public.messages where (sender_id = auth.uid() and recipient_id = person)
      or (sender_id = person and recipient_id = auth.uid())) then
    target := null;
  end if;
  if target is null or target = auth.uid() or public.is_blocked(target) then raise exception 'You cannot message this person'; end if;
  if (select count(*) from public.messages where sender_id = auth.uid() and created_at > now() - interval '1 day') >= 100 then
    raise exception 'You have reached the daily message limit'; end if;
  insert into public.messages (sender_id, recipient_id, body) values (auth.uid(), target, btrim(words));
  return target;
end $$;
create function public.my_chats() returns table (person uuid, full_name text, last_body text, unread bigint)
language sql stable security definer set search_path = '' as $$
  select x.other, p.full_name, (array_agg(x.body order by x.created_at desc))[1], count(*) filter (where x.recipient_id = auth.uid() and x.read_at is null)
  from (select *, case when sender_id = auth.uid() then recipient_id else sender_id end as other from public.messages
        where auth.uid() in (sender_id, recipient_id)) x
  join public.profiles p on p.id = x.other where not public.is_blocked(x.other)
  group by x.other, p.full_name order by max(x.created_at) desc $$;
create function public.chat_with(person uuid) returns table (body text, mine boolean, sent timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_blocked(person) then return; end if;
  update public.messages m set read_at = now() where m.recipient_id = auth.uid() and m.sender_id = person and m.read_at is null;
  return query select m.body, m.sender_id = auth.uid(), m.created_at from public.messages m
    where (m.sender_id = auth.uid() and m.recipient_id = person) or (m.sender_id = person and m.recipient_id = auth.uid())
    order by m.created_at desc limit 100;
end $$;
create function public.block_person(person uuid) returns void language sql security definer set search_path = '' as
$$ insert into public.blocks select auth.uid(), person where person <> auth.uid() and auth.uid() is not null on conflict do nothing $$;

do $$ declare f text; begin
  foreach f in array array['is_blocked(uuid)','can_see(uuid)','post_stats(uuid[])','toggle_like(uuid)','comments_of(uuid)','add_comment(uuid,text)',
    'delete_comment(uuid)','send_message(text,uuid,uuid)','my_chats()','chat_with(uuid)','block_person(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    if f not in ('is_blocked(uuid)','can_see(uuid)') then execute format('grant execute on function public.%s to authenticated', f); end if;
  end loop;
end $$;
