-- Daily import schedule. Safe to run more than once.
-- The call uses the project's legacy anon key, which is public by design (like the
-- publishable key); the function holds its own service key and only imports public games.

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
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtvdml0cWNkdGJ4eWZ2ZHFtc251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDU3MjcsImV4cCI6MjExMzEyMTcyN30.YmiiiMlS2h6M-2WrFcK434o4MWvySyKR_e9qPxq19pc"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
