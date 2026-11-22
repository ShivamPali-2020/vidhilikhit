-- ---------------------------------------------------------------------------
-- Heartbeats of scheduled jobs, for outside monitoring (UptimeRobot).
--
-- The booking sweep (`booking-sweep`, every 5 minutes through pg_cron and
-- pg_net) writes `ran_at` each time it finishes. `GET /api/health/deep`
-- reads it: the database answered, and the sweep ran in the last 15 minutes.
-- pg_cron only records that the request was queued, not that the backend did
-- the work, so the backend writes the heartbeat itself.
--
-- Only the backend (secret key) reads or writes it: nobody on the website can.
-- ---------------------------------------------------------------------------

create table public.job_heartbeats (
  name text primary key check (name ~ '^[a-z][a-z0-9-]{0,62}$'),
  ran_at timestamptz not null default now()
);

comment on table public.job_heartbeats is 'When each scheduled job last finished (written by the backend); read by GET /api/health/deep.';

alter table public.job_heartbeats enable row level security;
revoke all on public.job_heartbeats from anon, authenticated;
