create table public.news_sources (
  name text primary key check (char_length(btrim(name)) between 2 and 80),
  domain text not null check (domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$')
);
create table public.news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 150),
  summary text not null check (char_length(btrim(summary)) between 10 and 500),  -- short, in our own words
  source text not null references public.news_sources,
  published date not null,
  link text not null unique check (char_length(link) <= 500),
  created_at timestamptz not null default now()
);

create function public.check_news_link() returns trigger language plpgsql security definer set search_path = '' as $$
declare host text := lower(substring(new.link from '^https://([A-Za-z0-9.-]+)(?::[0-9]+)?(?:[/?#]|$)'));
        allowed text;
begin
  select domain into allowed from public.news_sources where name = new.source;
  if host is null or not (host = allowed or right(host, length(allowed) + 1) = '.' || allowed) then
    raise exception 'The link must be an https link on the approved source website';
  end if;
  return new;
end $$;
revoke execute on function public.check_news_link() from public, anon, authenticated;
create trigger news_link before insert or update on public.news
  for each row execute function public.check_news_link();

alter table public.news_sources enable row level security;
alter table public.news enable row level security;
revoke all on public.news_sources, public.news from anon, authenticated;
grant select on public.news_sources, public.news to anon, authenticated;
grant insert, delete on public.news_sources, public.news to authenticated;
create policy "read sources" on public.news_sources for select using (true);
create policy "read news" on public.news for select using (true);
create policy "admin adds source" on public.news_sources for insert to authenticated with check (public.my_role() = 'admin');
create policy "admin removes source" on public.news_sources for delete to authenticated using (public.my_role() = 'admin');
create policy "admin adds news" on public.news for insert to authenticated with check (public.my_role() = 'admin');
create policy "admin removes news" on public.news for delete to authenticated using (public.my_role() = 'admin');
