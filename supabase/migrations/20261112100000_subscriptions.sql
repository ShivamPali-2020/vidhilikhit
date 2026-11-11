-- Subscription plans and the clients who have them (docs/subscriptions/SKILL.md)
--
-- * subscription_plans: what Siddhesh offers ("Gold · 6 months · 5 Birth
--   Chart Readings + 5 Match Makings"), owners only. Its lines say which
--   consultations a credit is for: one consultation, or several sharing a
--   pool ("any 3 of Career, Prasna, Vastu").
-- * client_subscriptions: a plan a client has, by email (the email they sign
--   in with), with a copy of the plan as it was (`snapshot`), so editing a
--   plan later never changes what someone already has. Bought, or assigned
--   by an owner (paid to him directly, or complimentary). The amount is the
--   owners' (`subscription_amounts()`), like a booking's.
-- * subscription_events: every change the team made (assigned, credits
--   added or taken back, validity extended, cancelled), by whom and why.
--   Credits used are the bookings themselves (`bookings.subscription_id`):
--   a booking holds its credit while waiting, confirmed, done or a no-show;
--   declined, expired and cancelled ones give it back (the owner's choice:
--   any cancellation returns the credit).
-- * A trigger checks every credit booking against its plan in one step,
--   locking the subscription so two bookings can't spend the last credit.

-- ---------------------------------------------------------------------------
-- Bookings paid with a plan's credit
-- ---------------------------------------------------------------------------

alter table public.bookings drop constraint if exists bookings_paid_by_check;
alter table public.bookings add constraint bookings_paid_by_check check (paid_by in ('online', 'outside', 'free', 'subscription'));

comment on column public.bookings.paid_by is
  'online (the payment gateway), outside (paid to Siddhesh directly), free, or subscription (a credit of the client''s plan: subscription_id, subscription_line).';

-- ---------------------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------------------

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  -- Words in English, optionally Hindi and Marathi: { en, hi?, mr? }.
  name jsonb not null check (jsonb_typeof(name) = 'object' and length(trim(coalesce(name ->> 'en', ''))) between 1 and 80),
  description jsonb check (description is null or jsonb_typeof(description) = 'object'),
  ribbon jsonb check (ribbon is null or jsonb_typeof(ribbon) = 'object'),
  price_paise integer not null check (price_paise between 0 and 100000000),
  validity_count integer not null check (validity_count between 1 and 1000),
  validity_unit text not null check (validity_unit in ('days', 'months')),
  -- [{ id, services: [slug…], credits }]; checked fully by `cleanPlanLines()` (src/lib/subscriptions/plans.ts).
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 12 and pg_column_size(lines) <= 20000),
  -- Listed on the website's plans page (else only by its link, or assigned).
  shown boolean not null default false,
  -- New clients can get it (an inactive plan stays with those who have it).
  active boolean not null default true,
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.subscription_plans is
  'Plans Siddhesh offers: a price, how long it lasts, and credits for consultations. Owners only; the website reads shown ones through the backend.';

alter table public.subscription_plans enable row level security;
revoke all on table public.subscription_plans from anon, authenticated;
grant select, insert, update, delete on table public.subscription_plans to authenticated;

create policy "Owners manage plans" on public.subscription_plans
  for all to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

create trigger subscription_plans_updated_at
  before update on public.subscription_plans
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Clients' subscriptions
-- ---------------------------------------------------------------------------

create table public.client_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  -- The name to greet them by, and the language of their emails.
  contact_name text not null default '' check (length(contact_name) <= 80),
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr')),
  plan_id uuid references public.subscription_plans (id) on delete set null,
  -- The plan as they got it: { name, description?, ribbon?, lines: [{ id, services, credits }], validity: { count, unit } }.
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and jsonb_typeof(snapshot -> 'lines') = 'array' and pg_column_size(snapshot) <= 30000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  -- Bought on the website, or assigned in the dashboard.
  source text not null check (source in ('purchased', 'assigned')),
  paid_by text not null check (paid_by in ('online', 'outside', 'free')),
  amount_paise integer not null default 0 check (amount_paise >= 0),
  assigned_by uuid,
  note text check (note is null or length(note) <= 500),
  cancelled_at timestamptz,
  -- Which expiry emails have gone out ('ending', 'nudge', 'ended'), so each is sent once.
  notices_sent text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

comment on table public.client_subscriptions is
  'A plan a client has, by email, with the plan as it was then. Credits used are the bookings that name it; the team''s changes are in subscription_events.';

create index client_subscriptions_email on public.client_subscriptions (email, ends_at desc);
create index client_subscriptions_ends on public.client_subscriptions (ends_at) where status = 'active';

alter table public.client_subscriptions enable row level security;
revoke all on table public.client_subscriptions from anon, authenticated;
-- Everything but the amount (owners: `subscription_amounts()`).
grant select (id, email, contact_name, locale, plan_id, snapshot, starts_at, ends_at, status, source, paid_by, assigned_by, note, cancelled_at, created_at)
  on table public.client_subscriptions to authenticated;

create policy "The team and the client read a subscription" on public.client_subscriptions
  for select to authenticated
  using ((select public.is_admin()) or email = (select public.my_verified_email()));

-- ---------------------------------------------------------------------------
-- What the team changed
-- ---------------------------------------------------------------------------

create table public.subscription_events (
  id bigint generated always as identity primary key,
  subscription_id uuid not null references public.client_subscriptions (id) on delete cascade,
  kind text not null check (kind in ('granted', 'adjusted', 'extended', 'cancelled')),
  -- `adjusted`: the line and how many credits (+ given, − taken back).
  line_id text,
  credits integer check (credits is null or (credits <> 0 and credits between -100 and 100)),
  -- `extended`: the end before and after.
  from_ends_at timestamptz,
  to_ends_at timestamptz,
  note text check (note is null or length(note) <= 500),
  by_user uuid,
  -- Who did it, as the dashboard shows them (their team name, else their email).
  by_name text,
  created_at timestamptz not null default now()
);

comment on table public.subscription_events is
  'Every change to a client''s subscription: assigned, credits given or taken back, validity extended, cancelled; who and why.';

create index subscription_events_subscription on public.subscription_events (subscription_id, created_at);

alter table public.subscription_events enable row level security;
revoke all on table public.subscription_events from anon, authenticated;
grant select on table public.subscription_events to authenticated;

create policy "The team reads a subscription's changes" on public.subscription_events
  for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- A booking's credit
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column subscription_id uuid references public.client_subscriptions (id) on delete restrict,
  add column subscription_line text check (subscription_line is null or length(subscription_line) <= 40),
  -- The plan's name when booked, in the booking's language ("Gold plan"), like offer_label.
  add column plan_label text check (plan_label is null or length(plan_label) <= 80);

alter table public.bookings add constraint bookings_subscription_credit check ((subscription_id is null) = (subscription_line is null) and (subscription_id is null or paid_by = 'subscription'));

create index bookings_subscription on public.bookings (subscription_id, subscription_line) where subscription_id is not null;

comment on column public.bookings.subscription_id is
  'A booking paid with a credit of this subscription (paid_by = subscription), from its line subscription_line.';

grant select (subscription_id, subscription_line, plan_label) on table public.bookings to authenticated;

-- The statuses in which a booking holds its credit.
create or replace function public.holds_credit(p_status public.booking_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('awaiting_approval', 'confirmed', 'completed', 'no_show');
$$;

-- One line of a subscription: its credits as given, what the team changed,
-- and what bookings hold (`waiting`: requests; `used`: confirmed, done, no-show).
create or replace function public.subscription_line_counts(p_subscription uuid, p_line text)
returns table (credits integer, adjusted integer, waiting integer, used integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select (l ->> 'credits')::integer
                from public.client_subscriptions s, jsonb_array_elements(s.snapshot -> 'lines') l
               where s.id = p_subscription and l ->> 'id' = p_line), 0),
    coalesce((select sum(e.credits)::integer from public.subscription_events e
               where e.subscription_id = p_subscription and e.kind = 'adjusted' and e.line_id = p_line), 0),
    (select count(*)::integer from public.bookings b
      where b.subscription_id = p_subscription and b.subscription_line = p_line and b.status = 'awaiting_approval'),
    (select count(*)::integer from public.bookings b
      where b.subscription_id = p_subscription and b.subscription_line = p_line and b.status in ('confirmed', 'completed', 'no_show'));
$$;

revoke execute on function public.subscription_line_counts(uuid, text) from public, anon, authenticated;

-- Checks a credit booking against its plan, in one step: the subscription
-- (locked) is active, the client's, covers this consultation on that line,
-- runs at the session's time, and has a credit left.
create or replace function public.check_subscription_credit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.client_subscriptions;
  line jsonb;
  counts record;
begin
  if not public.holds_credit(new.status) then
    return new;
  end if;
  select * into s from public.client_subscriptions where id = new.subscription_id for update;
  if s.id is null or s.status <> 'active' then
    raise exception 'plan_not_active' using errcode = 'P0001';
  end if;
  if s.email <> lower(new.contact_email) then
    raise exception 'plan_not_yours' using errcode = 'P0001';
  end if;
  if new.starts_at < s.starts_at or new.starts_at >= s.ends_at then
    raise exception 'plan_outside_dates' using errcode = 'P0001';
  end if;
  select l into line from jsonb_array_elements(s.snapshot -> 'lines') l where l ->> 'id' = new.subscription_line;
  if line is null or not ((line -> 'services') ? new.service_slug) then
    raise exception 'plan_not_for_this' using errcode = 'P0001';
  end if;
  select * into counts from public.subscription_line_counts(s.id, new.subscription_line);
  if counts.credits + counts.adjusted - counts.waiting - counts.used < 1 then
    raise exception 'plan_used_up' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_subscription_credit() from public, anon, authenticated;

create trigger bookings_subscription_credit
  before insert on public.bookings
  for each row when (new.subscription_id is not null)
  execute function public.check_subscription_credit();

-- ---------------------------------------------------------------------------
-- Reading credits
-- ---------------------------------------------------------------------------

-- Every line of some subscriptions with its counts (the backend's: no checks).
create or replace function public.subscription_line_table(p_ids uuid[])
returns table (subscription_id uuid, line_id text, services jsonb, credits integer, adjusted integer, waiting integer, used integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, l ->> 'id', l -> 'services', c.credits, c.adjusted, c.waiting, c.used
    from public.client_subscriptions s
    cross join lateral jsonb_array_elements(s.snapshot -> 'lines') with ordinality as x(l, n)
    cross join lateral public.subscription_line_counts(s.id, l ->> 'id') c
   where s.id = any (p_ids)
   order by s.id, x.n;
$$;

revoke execute on function public.subscription_line_table(uuid[]) from public, anon, authenticated;
grant execute on function public.subscription_line_table(uuid[]) to service_role;

-- The same for the team, and for the subscription's own client (others get nothing).
create or replace function public.subscription_lines(p_ids uuid[])
returns table (subscription_id uuid, line_id text, services jsonb, credits integer, adjusted integer, waiting integer, used integer)
language sql
stable
security definer
set search_path = ''
as $$
  select l.*
    from public.subscription_line_table(p_ids) l
    join public.client_subscriptions s on s.id = l.subscription_id
   where public.is_admin() or s.email = public.my_verified_email();
$$;

revoke execute on function public.subscription_lines(uuid[]) from public, anon;
grant execute on function public.subscription_lines(uuid[]) to authenticated;

-- What some subscriptions cost (owners only, like `booking_amounts()`).
create or replace function public.subscription_amounts(p_ids uuid[])
returns table (id uuid, amount_paise integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.amount_paise from public.client_subscriptions s where s.id = any (p_ids) and public.is_owner();
$$;

revoke execute on function public.subscription_amounts(uuid[]) from public, anon;
grant execute on function public.subscription_amounts(uuid[]) to authenticated;

-- Who is making a change, as the history shows them.
create or replace function public.team_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(trim(a.name), ''), a.email)
    from public.admin_emails a
   where a.email = public.my_verified_email();
$$;

revoke execute on function public.team_name() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The team's changes
-- ---------------------------------------------------------------------------

-- Gives (+) or takes back (−) credits on one line, with why. Never below
-- what bookings already hold. Owners and the team.
create or replace function public.adjust_subscription_credits(p_id uuid, p_line text, p_credits integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.client_subscriptions;
  counts record;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_credits is null or p_credits = 0 or abs(p_credits) > 100 then
    raise exception 'bad_credits' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'note_needed' using errcode = '22023';
  end if;
  select * into s from public.client_subscriptions where id = p_id for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from jsonb_array_elements(s.snapshot -> 'lines') l where l ->> 'id' = p_line) then
    raise exception 'no_such_line' using errcode = '22023';
  end if;
  select * into counts from public.subscription_line_counts(s.id, p_line);
  if counts.credits + counts.adjusted + p_credits < counts.waiting + counts.used then
    raise exception 'below_used' using errcode = '22023';
  end if;
  insert into public.subscription_events (subscription_id, kind, line_id, credits, note, by_user, by_name)
  values (s.id, 'adjusted', p_line, p_credits, left(trim(p_note), 500), auth.uid(), public.team_name());
end;
$$;

revoke execute on function public.adjust_subscription_credits(uuid, text, integer, text) from public, anon;
grant execute on function public.adjust_subscription_credits(uuid, text, integer, text) to authenticated;

-- Moves a subscription's end (later, or earlier but never before a session
-- it holds), with why. Owners and the team.
create or replace function public.extend_subscription(p_id uuid, p_ends_at timestamptz, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.client_subscriptions;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'note_needed' using errcode = '22023';
  end if;
  select * into s from public.client_subscriptions where id = p_id for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_ends_at is null or p_ends_at <= s.starts_at or p_ends_at > s.starts_at + interval '10 years' then
    raise exception 'bad_end' using errcode = '22023';
  end if;
  if exists (select 1 from public.bookings b where b.subscription_id = s.id and public.holds_credit(b.status) and b.starts_at >= p_ends_at) then
    raise exception 'session_after_end' using errcode = '22023';
  end if;
  if p_ends_at = s.ends_at then
    return;
  end if;
  update public.client_subscriptions set ends_at = p_ends_at where id = s.id;
  insert into public.subscription_events (subscription_id, kind, from_ends_at, to_ends_at, note, by_user, by_name)
  values (s.id, 'extended', s.ends_at, p_ends_at, left(trim(p_note), 500), auth.uid(), public.team_name());
end;
$$;

revoke execute on function public.extend_subscription(uuid, timestamptz, text) from public, anon;
grant execute on function public.extend_subscription(uuid, timestamptz, text) to authenticated;

-- Ends a subscription now (no more credit bookings; ones already made stay). Owners only.
create or replace function public.cancel_subscription(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.client_subscriptions;
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into s from public.client_subscriptions where id = p_id for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.status = 'cancelled' then
    return;
  end if;
  update public.client_subscriptions set status = 'cancelled', cancelled_at = now() where id = s.id;
  insert into public.subscription_events (subscription_id, kind, note, by_user, by_name)
  values (s.id, 'cancelled', nullif(left(trim(coalesce(p_note, '')), 500), ''), auth.uid(), public.team_name());
end;
$$;

revoke execute on function public.cancel_subscription(uuid, text) from public, anon;
grant execute on function public.cancel_subscription(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Expiry emails (the sweep)
-- ---------------------------------------------------------------------------

-- Credits left on a whole subscription (every line added up).
create or replace function public.subscription_credits_left(p_subscription uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(greatest(0, c.credits + c.adjusted - c.waiting - c.used)), 0)::integer
    from public.client_subscriptions s
    cross join lateral jsonb_array_elements(s.snapshot -> 'lines') l
    cross join lateral public.subscription_line_counts(s.id, l ->> 'id') c
   where s.id = p_subscription;
$$;

revoke execute on function public.subscription_credits_left(uuid) from public, anon, authenticated;

-- One expiry email at a time per subscription (the backend's sweep): the
-- highest-priority notice not yet sent (ended, then ending soon, then an
-- unused-credits nudge), marked sent so it goes only once. Lead time: 30 days
-- for plans of 3 months or more, else 7 days.
create or replace function public.claim_subscription_notices(p_limit integer default 20)
returns table (
  id uuid,
  email text,
  contact_name text,
  locale text,
  snapshot jsonb,
  starts_at timestamptz,
  ends_at timestamptz,
  notice text,
  credits_left integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with due as (
    select s.*,
           public.subscription_credits_left(s.id) as credits_left,
           case when s.ends_at - s.starts_at >= interval '90 days' then interval '30 days' else interval '7 days' end as lead
      from public.client_subscriptions s
     where s.status = 'active'
     for update skip locked
  ),
  picked as (
    select d.*,
           case
             when d.ends_at <= now() and not ('ended' = any (d.notices_sent)) then 'ended'
             when now() >= d.ends_at - d.lead and now() < d.ends_at and not ('ending' = any (d.notices_sent)) then 'ending'
             when d.credits_left > 0 and now() >= d.ends_at - interval '20 days' and now() < d.ends_at - interval '2 days' and not ('nudge' = any (d.notices_sent)) then 'nudge'
             else null
           end as notice
      from due d
  ),
  chosen as (
    select * from picked where notice is not null order by ends_at asc limit greatest(coalesce(p_limit, 20), 1)
  ),
  marked as (
    update public.client_subscriptions s
       set notices_sent = array_append(s.notices_sent, c.notice)
      from chosen c
     where s.id = c.id
    returning s.id
  )
  select c.id, c.email, c.contact_name, c.locale, c.snapshot, c.starts_at, c.ends_at, c.notice, c.credits_left
    from chosen c;
end;
$$;

revoke execute on function public.claim_subscription_notices(integer) from public, anon, authenticated;
grant execute on function public.claim_subscription_notices(integer) to service_role;

-- Gives a notice back for the next sweep when its email fails (the backend).
create or replace function public.release_subscription_notice(p_id uuid, p_notice text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.client_subscriptions
     set notices_sent = array_remove(notices_sent, p_notice)
   where id = p_id;
$$;

revoke execute on function public.release_subscription_notice(uuid, text) from public, anon, authenticated;
grant execute on function public.release_subscription_notice(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- The dashboard's list of subscriptions (docs/supabase/SKILL.md → Lists at scale)
-- ---------------------------------------------------------------------------

-- One page: `active` (running now or starting later, soonest end first),
-- `ending` (active and ending within 30 days), `ended` (ended or cancelled,
-- latest first); a search looks through all (name, email, plan).
create or replace function public.dashboard_subscriptions(
  p_tab text default 'active',
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  email text,
  contact_name text,
  plan_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  source text,
  paid_by text,
  created_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with chosen as (
    select s.*, s.snapshot -> 'name' ->> 'en' as plan_name
      from public.client_subscriptions s
     where public.is_admin()
       and case
             when public.contains_pattern(p_query) is not null then
               lower(s.contact_name || ' ' || s.email || ' ' || coalesce(s.snapshot -> 'name' ->> 'en', '')) like public.contains_pattern(p_query)
             when p_tab = 'active' then s.status = 'active' and s.ends_at > now()
             when p_tab = 'ending' then s.status = 'active' and s.ends_at > now() and s.ends_at <= now() + interval '30 days'
             when p_tab = 'ended' then s.status = 'cancelled' or s.ends_at <= now()
             else false
           end
  )
  select c.id, c.email, c.contact_name, c.plan_name, c.starts_at, c.ends_at, c.status, c.source, c.paid_by, c.created_at, count(*) over ()
    from chosen c
   order by
     case when p_tab in ('active', 'ending') and public.contains_pattern(p_query) is null then c.ends_at end asc,
     c.created_at desc,
     c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.dashboard_subscriptions(text, text, integer, integer) from public, anon;
grant execute on function public.dashboard_subscriptions(text, text, integer, integer) to authenticated;

-- How many in each tab.
create or replace function public.dashboard_subscription_counts()
returns table (active bigint, ending bigint, ended bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*) filter (where s.status = 'active' and s.ends_at > now()),
    count(*) filter (where s.status = 'active' and s.ends_at > now() and s.ends_at <= now() + interval '30 days'),
    count(*) filter (where s.status = 'cancelled' or s.ends_at <= now())
    from public.client_subscriptions s
   where public.is_admin();
$$;

revoke execute on function public.dashboard_subscription_counts() from public, anon;
grant execute on function public.dashboard_subscription_counts() to authenticated;

-- ---------------------------------------------------------------------------
-- The Bookings page's list: also what a booking is (combo, extra questions, plan credit)
-- ---------------------------------------------------------------------------

drop function if exists public.dashboard_bookings(text, text, integer, integer);

create function public.dashboard_bookings(
  p_tab text default 'requests',
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  reference text,
  user_id uuid,
  service_slug text,
  starts_at timestamptz,
  ends_at timestamptz,
  busy_until timestamptz,
  status public.booking_status,
  meet_url text,
  confirm_by timestamptz,
  created_at timestamptz,
  locale text,
  contact_name text,
  contact_email text,
  contact_phone text,
  details jsonb,
  made_by uuid,
  paid_by text,
  hold_expires_at timestamptz,
  offer_id uuid,
  offer_label text,
  gateway_offer text,
  combo jsonb,
  questions jsonb,
  subscription_id uuid,
  subscription_line text,
  plan_label text,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text := public.contains_pattern(p_query);
  digits text := public.digits_pattern(p_query);
  sort_key text := 'b.starts_at';
  ascending boolean := false;
  condition text;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if pattern is not null then
    condition := 'public.booking_search_text(b.contact_name, b.contact_email, b.contact_phone, b.reference, b.offer_label, b.gateway_offer, b.gateway_offer_details ->> ''code'') like $1'
      || case when digits is not null then ' or public.booking_search_text(b.contact_name, b.contact_email, b.contact_phone, b.reference, b.offer_label, b.gateway_offer, b.gateway_offer_details ->> ''code'') like $2' else '' end;
  elsif p_tab = 'requests' then
    condition := 'b.status = ''awaiting_approval''';
    sort_key := 'coalesce(b.confirm_by, b.starts_at)';
    ascending := true;
  elsif p_tab = 'upcoming' then
    condition := 'b.status in (''confirmed'', ''held'') and b.ends_at >= now()';
    ascending := true;
  elsif p_tab = 'past' then
    condition := 'b.status in (''completed'', ''no_show'') or (b.status in (''confirmed'', ''held'') and b.ends_at < now())';
  elsif p_tab = 'closed' then
    condition := 'b.status in (''declined'', ''cancelled'', ''refund_pending'', ''refunded'', ''expired'')';
  else
    raise exception 'unknown tab' using errcode = '22023';
  end if;

  return query execute format(
    'select b.id, b.reference, b.user_id, b.service_slug, b.starts_at, b.ends_at, b.busy_until, b.status, b.meet_url, b.confirm_by,
            b.created_at, b.locale, b.contact_name, b.contact_email, b.contact_phone, b.details, b.made_by, b.paid_by,
            b.hold_expires_at, b.offer_id, b.offer_label, b.gateway_offer, b.combo, b.questions, b.subscription_id, b.subscription_line, b.plan_label, count(*) over ()
       from public.bookings b
      where (b.status not in (''held'', ''expired'') or b.made_by is not null)
        and (%2$s)
      order by %1$s %3$s, b.id %3$s
      limit $3 offset $4',
    sort_key, condition, case when ascending then 'asc' else 'desc' end
  )
  using pattern, digits, least(greatest(coalesce(p_limit, 50), 1), 200), greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function public.dashboard_bookings(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.dashboard_bookings(text, text, integer, integer) to authenticated;
