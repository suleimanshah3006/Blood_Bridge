alter table public.profiles add column headline text check (char_length(headline) <= 120),
  add column work text check (char_length(work) <= 200),
  add column education text check (char_length(education) <= 200),
  add column website text check (char_length(website) <= 200);
grant update (headline, work, education, website) on public.profiles to authenticated;
alter table public.posts add column pinned boolean not null default false,
  add column comments_off boolean not null default false,
  add column binned_at timestamptz;
grant update (pinned, comments_off, binned_at) on public.posts to authenticated;

create or replace function public.can_see(post uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select auth.uid() is not null and exists (select 1 from public.posts t where t.id = post and t.binned_at is null
   and (t.kind = 'post' or t.approved or t.author_id = auth.uid()) and not public.is_blocked(t.author_id)) $$;

create or replace function public.feed(view text)
returns table (id uuid, kind text, body text, author text, mine boolean, saved boolean, approved boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.kind, t.body, p.full_name, t.author_id = auth.uid(), s.post_id is not null, t.approved, t.created_at
  from public.posts t join public.profiles p on p.id = t.author_id
  left join public.saved s on s.post_id = t.id and s.user_id = auth.uid()
  where auth.uid() is not null and t.binned_at is null and case
    when view in ('review','reports') then public.my_role() = 'admin' and case view
      when 'review' then t.kind = 'story' and not t.approved
      else exists (select 1 from public.reports r where r.post_id = t.id) end
    else (t.kind = 'post' or t.approved or t.author_id = auth.uid()) and not public.is_blocked(t.author_id)
      and case view when 'stories' then t.kind = 'story' when 'saved' then s.post_id is not null else t.kind = 'post' end
  end order by t.created_at desc limit 50 $$;

drop function public.my_posts();
create function public.my_posts() returns table (id uuid, kind text, body text, approved boolean, created_at timestamptz, views bigint, pinned boolean, binned boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.kind, t.body, t.approved, t.created_at, (select count(*) from public.post_views v where v.post_id = t.id), t.pinned, t.binned_at is not null
  from public.posts t where t.author_id = auth.uid() order by t.pinned desc, t.created_at desc limit 100 $$;
revoke execute on function public.my_posts() from public, anon, authenticated;
grant execute on function public.my_posts() to authenticated;

create function public.check_comments_open() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.posts where id = new.post_id and comments_off and author_id <> new.author_id) then
    raise exception 'Comments are turned off for this post'; end if;
  return new;
end $$;
revoke execute on function public.check_comments_open() from public, anon, authenticated;
create trigger comments_open before insert on public.comments for each row execute function public.check_comments_open();

-- Empty the bin after 30 days.
do $$ begin
  perform cron.schedule('empty-bin', '30 0 * * *', 'delete from public.posts where binned_at < now() - interval ''30 days''');
exception when others then raise notice 'Schedule not created: %', sqlerrm;
end $$;
