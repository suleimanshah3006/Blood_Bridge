-- Private photo storage: each person can reach only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg']) on conflict (id) do nothing;
create policy "own photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

create table public.post_views (
  post_id uuid references public.posts on delete cascade,
  viewer_id uuid references auth.users on delete cascade,
  primary key (post_id, viewer_id));
alter table public.post_views enable row level security;
revoke all on public.post_views from anon, authenticated;

create function public.record_views(ids uuid[]) returns void language sql security definer set search_path = '' as $$
  insert into public.post_views select t.id, auth.uid() from public.posts t
  where t.id = any(ids[1:50]) and public.can_see(t.id) and t.author_id <> auth.uid() on conflict do nothing $$;
create function public.my_posts() returns table (id uuid, kind text, body text, approved boolean, created_at timestamptz, views bigint)
language sql stable security definer set search_path = '' as $$
  select t.id, t.kind, t.body, t.approved, t.created_at, (select count(*) from public.post_views v where v.post_id = t.id)
  from public.posts t where t.author_id = auth.uid() order by t.created_at desc limit 50 $$;
create function public.my_reach() returns table (views bigint, people bigint) language sql stable security definer set search_path = '' as $$
  select count(*), count(distinct v.viewer_id) from public.post_views v join public.posts t on t.id = v.post_id where t.author_id = auth.uid() $$;
revoke execute on function public.record_views(uuid[]), public.my_posts(), public.my_reach() from public, anon, authenticated;
grant execute on function public.record_views(uuid[]), public.my_posts(), public.my_reach() to authenticated;
