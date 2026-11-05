-- Email marketing (docs/dashboard/SKILL.md → Campaigns): offers, festival
-- greetings, newsletters and updates to clients who said yes. Separate from
-- the booking emails, which never look at any of this.
--
-- • email_subscribers: one row per email that agreed (the tick box when
--   booking, their account page, or the team after they agreed another way),
--   and whether it still does. Nobody is subscribed without saying yes.
--   `token` is the secret in each email's unsubscribe link.
-- • email_campaigns: what an owner writes and sends (or schedules), with its
--   counts. Owners write drafts here; sending is the backend's.
-- • email_campaign_sends: one row per recipient while a campaign goes out (so
--   it can send in batches and never twice), cleared 90 days after it's done.

-- ---------------------------------------------------------------------------
-- Subscribers
-- ---------------------------------------------------------------------------

create table public.email_subscribers (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  name text not null default '' check (char_length(name) <= 80),
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr')),
  subscribed boolean not null default true,
  -- How it last changed: booking (tick box), account (their account page), team (the dashboard), link (unsubscribe link).
  changed_by text not null check (changed_by in ('booking', 'account', 'team', 'link')),
  changed_at timestamptz not null default now(),
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

comment on table public.email_subscribers is
  'Who agreed to marketing emails, and whether they still do. Booking emails ignore it. Owners read it; changes go through set_subscription() / set_my_marketing() / the backend.';

alter table public.email_subscribers enable row level security;
revoke all on table public.email_subscribers from anon, authenticated;
-- Not the token: it would let anyone holding it unsubscribe that person.
grant select (email, name, locale, subscribed, changed_by, changed_at, created_at) on table public.email_subscribers to authenticated;

create policy "Owners see the subscribers" on public.email_subscribers for select to authenticated using ((select public.is_owner()));

-- An owner subscribes a client who agreed another way, or unsubscribes one.
-- The name and language come from their latest booking (or account).
create or replace function public.set_subscription(p_email text, p_subscribed boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_name text;
  v_locale text;
begin
  if not public.is_owner() then
    raise exception 'Only an owner can change subscriptions' using errcode = '42501';
  end if;
  select b.contact_name, b.locale into v_name, v_locale
  from public.bookings b where b.contact_email = v_email order by b.created_at desc limit 1;
  if v_name is null then
    select coalesce(p.full_name, ''), p.locale into v_name, v_locale from public.profiles p where lower(p.email) = v_email limit 1;
  end if;
  insert into public.email_subscribers (email, name, locale, subscribed, changed_by)
  values (v_email, left(coalesce(v_name, ''), 80), coalesce(v_locale, 'en'), p_subscribed, 'team')
  on conflict (email) do update set subscribed = excluded.subscribed, changed_by = 'team', changed_at = now();
  return p_subscribed;
end;
$$;

-- The signed-in person's own subscription (null: never said yes or no).
create or replace function public.my_marketing()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select s.subscribed from public.email_subscribers s where s.email = (select public.my_verified_email());
$$;

-- The signed-in person says yes or no from their account page (proven email only).
create or replace function public.set_my_marketing(p_subscribed boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := public.my_verified_email();
  v_name text;
  v_locale text;
begin
  if v_email is null then
    raise exception 'Sign in with a proven email first' using errcode = '42501';
  end if;
  select coalesce(p.full_name, ''), p.locale into v_name, v_locale from public.profiles p where p.id = (select auth.uid());
  insert into public.email_subscribers (email, name, locale, subscribed, changed_by)
  values (v_email, left(coalesce(v_name, ''), 80), coalesce(v_locale, 'en'), p_subscribed, 'account')
  on conflict (email) do update set subscribed = excluded.subscribed, changed_by = 'account', changed_at = now();
  return p_subscribed;
end;
$$;

revoke all on function public.set_subscription(text, boolean) from public, anon;
revoke all on function public.my_marketing() from public, anon;
revoke all on function public.set_my_marketing(boolean) from public, anon;
grant execute on function public.set_subscription(text, boolean) to authenticated;
grant execute on function public.my_marketing() to authenticated;
grant execute on function public.set_my_marketing(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------

create table public.email_campaigns (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'update' check (kind in ('offer', 'greeting', 'newsletter', 'blog', 'update')),
  subject text not null default '' check (char_length(subject) <= 150),
  -- The notes editor's text (a few marks: headings, lists, bold, italic).
  body text not null default '' check (char_length(body) <= 20000),
  -- Everyone subscribed, or the clients chosen (still only those subscribed when it sends).
  audience text not null default 'all' check (audience in ('all', 'chosen')),
  chosen text[] not null default '{}' check (cardinality(chosen) <= 5000),
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent', 'cancelled')),
  send_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  recipients integer not null default 0,
  sent integer not null default 0,
  failed integer not null default 0,
  unsubscribed integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.email_campaigns is
  'Marketing emails: owners write drafts; the backend schedules, sends and counts them.';

create index email_campaigns_due_idx on public.email_campaigns (send_at) where status in ('scheduled', 'sending');

create trigger email_campaigns_stamp_editor
  before insert or update on public.email_campaigns
  for each row execute function public.stamp_editor();

alter table public.email_campaigns enable row level security;
revoke all on table public.email_campaigns from anon, authenticated;
grant select, delete on table public.email_campaigns to authenticated;
grant insert (kind, subject, body, audience, chosen) on table public.email_campaigns to authenticated;
grant update (kind, subject, body, audience, chosen) on table public.email_campaigns to authenticated;

create policy "Owners see campaigns" on public.email_campaigns for select to authenticated using ((select public.is_owner()));
create policy "Owners write campaigns" on public.email_campaigns for insert to authenticated with check ((select public.is_owner()) and status = 'draft');
create policy "Owners edit drafts" on public.email_campaigns for update to authenticated
  using ((select public.is_owner()) and status = 'draft')
  with check ((select public.is_owner()) and status = 'draft');
create policy "Owners remove drafts" on public.email_campaigns for delete to authenticated
  using ((select public.is_owner()) and status in ('draft', 'cancelled'));

-- ---------------------------------------------------------------------------
-- Each recipient of a campaign
-- ---------------------------------------------------------------------------

create table public.email_campaign_sends (
  campaign_id uuid not null references public.email_campaigns (id) on delete cascade,
  email text not null check (char_length(email) <= 254),
  -- queued → sending → sent / failed; skipped: unsubscribed before their turn.
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  error text check (char_length(error) <= 300),
  claimed_at timestamptz,
  sent_at timestamptz,
  primary key (campaign_id, email)
);

comment on table public.email_campaign_sends is
  'One row per recipient while a campaign goes out (batches, never twice); cleared 90 days after it finishes.';

create index email_campaign_sends_status_idx on public.email_campaign_sends (status, sent_at);

alter table public.email_campaign_sends enable row level security;
revoke all on table public.email_campaign_sends from anon, authenticated;
grant select on table public.email_campaign_sends to authenticated;

create policy "Owners see who a campaign went to" on public.email_campaign_sends for select to authenticated using ((select public.is_owner()));
