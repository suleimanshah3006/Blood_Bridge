alter table public.posts add column video text check (video like author_id::text || '/%');
grant insert (video) on public.posts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 20971520, array['video/mp4','video/webm','video/quicktime']) on conflict (id) do nothing;

create policy "upload own video" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own video" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
-- A video can be watched only by someone who can see its post.
create function public.can_watch(file text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.posts p where p.video = file and public.can_see(p.id)) $$;
revoke execute on function public.can_watch(text) from public, anon;
grant execute on function public.can_watch(text) to authenticated;
create policy "watch video" on storage.objects for select to authenticated using (bucket_id = 'videos' and (
  (storage.foldername(name))[1] = auth.uid()::text or public.can_watch(name)));

create function public.post_videos(ids uuid[]) returns table (id uuid, video text)
language sql stable security definer set search_path = '' as
$$ select t.id, t.video from public.posts t where t.id = any(ids[1:50]) and t.video is not null and public.can_see(t.id) $$;
revoke execute on function public.post_videos(uuid[]) from public, anon, authenticated;
grant execute on function public.post_videos(uuid[]) to authenticated;
