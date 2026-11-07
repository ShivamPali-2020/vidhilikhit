-- ---------------------------------------------------------------------------
-- The sweep's address comes from each project's own vault.
--
-- `20261031100000_bookings_payments.sql` scheduled `booking-sweep` with the
-- test project's URL written in, so a second project (production) would
-- sweep the test backend. Each project now keeps its own address in the
-- vault as `project_url` (`https://<ref>.supabase.co`, stored once by the
-- owner before this migration runs, next to `cron_secret`):
--
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--
-- Without it the job's request has no address and fails (visible in
-- `net._http_response` and Integrations → Cron), so nothing reaches another
-- project's backend. Rescheduling under the same name replaces the job.
-- The test database has no pg_cron, so the block skips itself there.
-- ---------------------------------------------------------------------------

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule(
      'booking-sweep',
      '*/5 * * * *',
      $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/api/cron/sweep',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 20000
        );
      $job$
    );
  end if;
end;
$cron$;
