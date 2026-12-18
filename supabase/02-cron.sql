-- Daily import schedule. Safe to run more than once.
-- Before running, store the secrets once (SQL editor, not committed):
--   select vault.create_secret('<PROJECT_URL>', 'project_url');
--   select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
-- <PROJECT_URL> looks like https://xxxx.supabase.co (no trailing slash).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('coach-import')
where exists (select 1 from cron.job where jobname = 'coach-import');

select cron.schedule(
  'coach-import',
  '17 6 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/import',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{}'::jsonb
  );
  $$
);
