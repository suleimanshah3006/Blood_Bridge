create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null default 'post' check (kind in ('post','story')),
  body text not null check (char_length(btrim(body)) between 3 and 1000),
  consent boolean not null default false,
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind = 'post' or consent)  -- a story needs the patient's consent
);
create table public.saved (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  post_id uuid references public.posts on delete cascade,
  primary key (user_id, post_id)
);
create table public.reports (
  reporter_id uuid not null default auth.uid() references auth.users on delete cascade,
  post_id uuid references public.posts on delete cascade,
  primary key (reporter_id, post_id)
);
create table public.blocks (
  blocker_id uuid references auth.users on delete cascade,
  blocked_id uuid references auth.users on delete cascade,
  primary key (blocker_id, blocked_id)
);
alter table public.posts enable row level security;
alter table public.saved enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;
revoke all on public.posts, public.saved, public.reports, public.blocks from anon, authenticated;
grant select, delete on public.posts to authenticated;
grant insert (kind, body, consent), update (body) on public.posts to authenticated;
grant select, insert, delete on public.saved to authenticated;
grant insert on public.reports to authenticated;

create policy "see own or admin" on public.posts for select to authenticated using (author_id = auth.uid() or public.my_role() = 'admin');
create policy "write own" on public.posts for insert to authenticated with check (author_id = auth.uid() and not approved);
create policy "edit own" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own or admin" on public.posts for delete to authenticated using (author_id = auth.uid() or public.my_role() = 'admin');
create policy "own saved" on public.saved for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "report" on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- An edited story must be approved again.
create function public.reset_approval() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.body is distinct from old.body then new.approved := false; end if;
  return new;
end $$;
revoke execute on function public.reset_approval() from public, anon, authenticated;
create trigger post_edited before update on public.posts for each row execute function public.reset_approval();

create function public.feed(view text)
returns table (id uuid, kind text, body text, author text, mine boolean, saved boolean, approved boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.kind, t.body, p.full_name, t.author_id = auth.uid(), s.post_id is not null, t.approved, t.created_at
  from public.posts t
  join public.profiles p on p.id = t.author_id
  left join public.saved s on s.post_id = t.id and s.user_id = auth.uid()
  where auth.uid() is not null and case
    when view in ('review','reports') then public.my_role() = 'admin' and case view
      when 'review' then t.kind = 'story' and not t.approved
      else exists (select 1 from public.reports r where r.post_id = t.id) end
    else (t.kind = 'post' or t.approved or t.author_id = auth.uid())
      and not exists (select 1 from public.blocks b where (b.blocker_id = auth.uid() and b.blocked_id = t.author_id)
                                                      or (b.blocker_id = t.author_id and b.blocked_id = auth.uid()))
      and case view when 'stories' then t.kind = 'story' when 'saved' then s.post_id is not null else t.kind = 'post' end
  end
  order by t.created_at desc limit 50
$$;

create function public.approve_story(post uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Admin only'; end if;
  update public.posts set approved = true where id = post and kind = 'story';
end $$;
create function public.block_author(post uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.blocks select auth.uid(), author_id from public.posts
  where id = post and author_id <> auth.uid() and auth.uid() is not null on conflict do nothing
$$;
create function public.my_blocks() returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name from public.blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = auth.uid()
$$;
create function public.unblock(person uuid) returns void language sql security definer set search_path = '' as
$$ delete from public.blocks where blocker_id = auth.uid() and blocked_id = person $$;

revoke execute on function public.feed(text), public.approve_story(uuid), public.block_author(uuid),
  public.my_blocks(), public.unblock(uuid) from public, anon, authenticated;
grant execute on function public.feed(text), public.approve_story(uuid), public.block_author(uuid),
  public.my_blocks(), public.unblock(uuid) to authenticated;
