alter table public.news_sources add column feed_url text check (char_length(feed_url) <= 500 and feed_url like 'https://%');
alter table public.news alter column summary drop not null;  -- feed items store no article text
alter table public.news add column approved boolean not null default true;

drop policy "read news" on public.news;
create policy "read approved news" on public.news for select using (approved);
create policy "admin reads drafts" on public.news for select to authenticated using (public.my_role() = 'admin');
grant update (approved) on public.news to authenticated;
create policy "admin approves news" on public.news for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
grant update (feed_url) on public.news_sources to authenticated;
create policy "admin sets feed" on public.news_sources for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
