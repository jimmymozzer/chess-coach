-- Daily import schedule. Safe to run more than once.
-- The import function is deployed with verify_jwt off: calling it only fetches
-- Jimmy's public games and ratings, and it holds its own service key, so the
-- schedule needs no secret.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('coach-import')
where exists (select 1 from cron.job where jobname = 'coach-import');

select cron.schedule(
  'coach-import',
  '17 6 * * *',
  $$
  select net.http_post(
    url := 'https://kovitqcdtbxyfvdqmsnu.supabase.co/functions/v1/import',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
