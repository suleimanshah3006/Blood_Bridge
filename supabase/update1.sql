-- Run once in Supabase SQL Editor (after schema.sql and storage.sql).
create table saved_requests (
  user_id uuid not null references profiles on delete cascade,
  request_id uuid not null references requests on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
alter table saved_requests enable row level security;
create policy "own saved posts" on saved_requests for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- News is added by you in Table Editor > news (title and body).
create table news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  created_at timestamptz not null default now()
);
alter table news enable row level security;
create policy "news readable by members" on news for select to authenticated using (true);
