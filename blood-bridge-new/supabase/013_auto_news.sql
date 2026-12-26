-- Replace YOUR_HOOK_SECRET with your HOOK_SECRET, then run once. Do not share this file afterwards.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('import-news', '0 * * * *', $job$
  select net.http_post(
    url := 'https://livmthyucmryioekcfnu.supabase.co/functions/v1/import-feed',
    headers := '{"Content-Type":"application/json","x-hook-secret":"YOUR_HOOK_SECRET"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);
