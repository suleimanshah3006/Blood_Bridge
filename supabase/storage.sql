-- Run after schema.sql. Rules for the private "request-photos" bucket.
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'request-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "members view request photos" on storage.objects for select to authenticated
  using (bucket_id = 'request-photos');
