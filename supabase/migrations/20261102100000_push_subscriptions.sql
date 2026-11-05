-- The app's notifications (docs/app/SKILL.md): each device that turned them
-- on, for a signed-in account. Written and read by the backend only (the
-- secret key): a subscription's keys let anyone send that device messages,
-- so the website never sees anyone else's, nor its own after saving it.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The account's proven email when it subscribed: how the team's devices are found (admin_emails).
  email text not null check (char_length(email) <= 254),
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 30),
  -- The language the device was using: a client's notifications are in it.
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr')),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);
create index push_subscriptions_email_idx on public.push_subscriptions (email);

alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from anon, authenticated;
