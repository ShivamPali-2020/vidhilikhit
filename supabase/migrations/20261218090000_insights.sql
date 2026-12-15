-- Insights (docs/dashboard/SKILL.md → Insights): the dashboard's numbers about
-- the practice, worked out here from what's already stored, plus three small
-- additions that keep almost nothing:
--
-- * Payment problems: one row per failed try (a gateway's error, the payment
--   window closed without paying, or a window that never opened), for
--   bookings, plans bought online and payment links for credits; and the one
--   "Having trouble paying?" follow-up each may get.
-- * Website visitors: a visitor is a one-way hash (made by the backend from
--   their IP address, browser and a secret that changes every India day; the
--   address itself never reaches the database). Today's hashes are kept only
--   to count each visitor once; the sweep deletes them after the day, leaving
--   one summary row per day.
-- * Where a booking came from (`bookings.source`, a short word such as
--   `instagram`).
--
-- Kept small: daily rows (visitors and payment problems) for 13 months, then
-- merged into monthly totals (`tidy_insights()`, run by the sweep).
--
-- Every Insights function is `security definer`, answers owners and the team
-- (`is_admin()`), and gives money to owners only.

-- ---------------------------------------------------------------------------
-- Where a booking came from
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column source text check (source is null or source ~ '^[a-z0-9][a-z0-9._-]{0,39}$');

comment on column public.bookings.source is
  'Where the client came from when they booked on the website (utm_source, else the site that sent them, else direct); null for bookings made by the team or before Insights.';

grant select (source) on table public.bookings to authenticated;

-- ---------------------------------------------------------------------------
-- Payment problems
-- ---------------------------------------------------------------------------

create table public.payment_failures (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  -- error: the gateway said the payment failed; dropped: the window was closed
  -- without paying (and without an error); not_opened: the window never opened.
  kind text not null check (kind in ('error', 'dropped', 'not_opened')),
  booking_id uuid references public.bookings (id) on delete cascade,
  plan_order_id uuid references public.plan_orders (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  provider text not null default '' check (char_length(provider) <= 20),
  -- The gateway's payment id, or the browser's own id for a try the gateway never saw: each try once.
  attempt text not null check (char_length(attempt) between 1 and 120),
  method text check (char_length(method) <= 40),
  code text check (char_length(code) <= 80),
  reason text check (char_length(reason) <= 300),
  -- Who the gateway blames: customer, bank, gateway… (when it says).
  source text check (char_length(source) <= 40),
  -- In plain words (src/lib/insights/payment-problems.ts → paymentCategory).
  category text not null check (category in ('wrong_pin', 'balance', 'declined', 'cancelled', 'timed_out', 'limit', 'gateway', 'closed', 'not_opened', 'other')),
  amount_paise integer check (amount_paise >= 0),
  check ((booking_id is null) <> (plan_order_id is null)),
  unique (provider, attempt)
);

comment on table public.payment_failures is
  'Each failed try to pay (gateway error, closed without paying, window never opened). Backend writes; read only through the Insights functions. Kept 13 months, then monthly totals.';

create index payment_failures_at_idx on public.payment_failures (at);
create index payment_failures_booking_idx on public.payment_failures (booking_id) where booking_id is not null;
create index payment_failures_order_idx on public.payment_failures (plan_order_id) where plan_order_id is not null;

alter table public.payment_failures enable row level security;
revoke all on table public.payment_failures from anon, authenticated;

-- One follow-up per booking or order, ever.
create table public.payment_followups (
  booking_id uuid unique references public.bookings (id) on delete cascade,
  plan_order_id uuid unique references public.plan_orders (id) on delete cascade,
  sent_at timestamptz not null default now(),
  -- What happened: emailed (the client and the owners), or skipped (paid meanwhile, or can't be paid any more).
  outcome text not null default 'claimed' check (outcome in ('claimed', 'emailed', 'skipped')),
  check ((booking_id is null) <> (plan_order_id is null))
);

alter table public.payment_followups enable row level security;
revoke all on table public.payment_followups from anon, authenticated;

-- Older payment problems, merged by month.
create table public.payment_failure_months (
  month date not null,
  kind text not null,
  category text not null,
  provider text not null default '',
  method text not null default '',
  failures integer not null default 0,
  primary key (month, kind, category, provider, method)
);

alter table public.payment_failure_months enable row level security;
revoke all on table public.payment_failure_months from anon, authenticated;

-- A failed try, once (the webhook and the payment check may both report it). True when it's new.
create or replace function public.note_payment_failure(
  p_kind text,
  p_booking uuid,
  p_order uuid,
  p_email text,
  p_provider text,
  p_attempt text,
  p_method text,
  p_code text,
  p_reason text,
  p_source text,
  p_category text,
  p_amount integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  insert into public.payment_failures (kind, booking_id, plan_order_id, email, provider, attempt, method, code, reason, source, category, amount_paise)
  values (p_kind, p_booking, p_order, lower(btrim(p_email)), coalesce(p_provider, ''), left(p_attempt, 120),
          left(nullif(btrim(p_method), ''), 40), left(nullif(btrim(p_code), ''), 80), left(nullif(btrim(p_reason), ''), 300),
          left(nullif(btrim(p_source), ''), 40), p_category, p_amount)
  on conflict (provider, attempt) do nothing;
  get diagnostics added = row_count;
  return added > 0;
end;
$$;

-- Bookings and orders whose last failed try was over `p_quiet` ago (and within
-- `p_within`, so nothing old is emailed), each claimed once for its follow-up.
create or replace function public.claim_payment_followups(p_quiet interval default interval '1 hour', p_within interval default interval '2 days', p_limit integer default 20)
returns table (booking_id uuid, plan_order_id uuid, email text, tries integer, last_at timestamptz, last_kind text, last_category text, last_reason text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with latest as (
    select f.booking_id, f.plan_order_id, max(f.at) as last_at, count(*)::integer as tries
      from public.payment_failures f
     where f.at > now() - p_within
     group by f.booking_id, f.plan_order_id
    having max(f.at) <= now() - p_quiet
  ),
  due as (
    select l.*
      from latest l
     where not exists (select 1 from public.payment_followups u where u.booking_id = l.booking_id or u.plan_order_id = l.plan_order_id)
     order by l.last_at
     limit greatest(coalesce(p_limit, 20), 1)
  ),
  claimed as (
    insert into public.payment_followups (booking_id, plan_order_id)
    select d.booking_id, d.plan_order_id from due d
    on conflict do nothing
    returning payment_followups.booking_id, payment_followups.plan_order_id
  )
  select c.booking_id, c.plan_order_id, lf.email, d.tries, d.last_at, lf.kind, lf.category, lf.reason
    from claimed c
    join due d on d.booking_id is not distinct from c.booking_id and d.plan_order_id is not distinct from c.plan_order_id
    cross join lateral (
      select f.email, f.kind, f.category, f.reason
        from public.payment_failures f
       where f.booking_id is not distinct from c.booking_id and f.plan_order_id is not distinct from c.plan_order_id
       order by f.at desc
       limit 1
    ) lf;
end;
$$;

create or replace function public.mark_payment_followup(p_booking uuid, p_order uuid, p_outcome text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payment_followups
     set outcome = p_outcome
   where (p_booking is not null and booking_id = p_booking) or (p_order is not null and plan_order_id = p_order);
$$;

-- ---------------------------------------------------------------------------
-- Website visitors
-- ---------------------------------------------------------------------------

-- Today's secret for hashing visitors; yesterday's is deleted by the sweep.
create table public.visitor_salts (
  day date primary key,
  salt text not null
);

-- Today's visitors (hashes only), to count each once and each step once.
create table public.site_visitors (
  day date not null,
  visitor text not null check (visitor ~ '^[0-9a-f]{64}$'),
  -- 1: looked at consultations, 2: opened a booking form, 4: used a free tool.
  steps smallint not null default 0,
  primary key (day, visitor)
);

-- One row per India day.
create table public.site_days (
  day date primary key,
  visitors integer not null default 0,
  views integer not null default 0,
  consult integer not null default 0,
  form integer not null default 0,
  tool integer not null default 0,
  -- { key: count }; trimmed to the top 10 (+ "other") once the day is over.
  pages jsonb not null default '{}'::jsonb,
  sources jsonb not null default '{}'::jsonb,
  devices jsonb not null default '{}'::jsonb,
  langs jsonb not null default '{}'::jsonb,
  closed boolean not null default false
);

-- Days older than 13 months, merged by month.
create table public.site_months (
  month date primary key,
  visitors integer not null default 0,
  views integer not null default 0,
  consult integer not null default 0,
  form integer not null default 0,
  tool integer not null default 0,
  pages jsonb not null default '{}'::jsonb,
  sources jsonb not null default '{}'::jsonb,
  devices jsonb not null default '{}'::jsonb,
  langs jsonb not null default '{}'::jsonb
);

alter table public.visitor_salts enable row level security;
alter table public.site_visitors enable row level security;
alter table public.site_days enable row level security;
alter table public.site_months enable row level security;
revoke all on table public.visitor_salts, public.site_visitors, public.site_days, public.site_months from anon, authenticated;

-- { key: count } maps.
create or replace function public.add_counts(a jsonb, b jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(k, n), '{}'::jsonb)
    from (
      select e.key as k, sum(e.value::bigint) as n
        from (select * from jsonb_each_text(coalesce(a, '{}'::jsonb)) union all select * from jsonb_each_text(coalesce(b, '{}'::jsonb))) e
       group by e.key
    ) s;
$$;

create aggregate public.sum_counts(jsonb) (
  sfunc = public.add_counts,
  stype = jsonb,
  initcond = '{}'
);

-- One more for `p_key`; past `p_cap` keys, new ones count as "other".
create or replace function public.bump_count(p_map jsonb, p_key text, p_cap integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_key is null or p_key = '' then p_map
    when p_map ? p_key or (select count(*) from jsonb_object_keys(p_map)) < p_cap
      then jsonb_set(p_map, array[p_key], to_jsonb(coalesce((p_map ->> p_key)::bigint, 0) + 1))
    else jsonb_set(p_map, array['other'], to_jsonb(coalesce((p_map ->> 'other')::bigint, 0) + 1))
  end;
$$;

-- The `p_top` biggest, the rest added up as "other".
create or replace function public.top_counts(p_map jsonb, p_top integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with ranked as (
    select e.key, e.value::bigint as n, row_number() over (order by e.value::bigint desc, e.key) as r
      from jsonb_each_text(coalesce(p_map, '{}'::jsonb)) e
     where e.key <> 'other'
  )
  select public.add_counts(
    coalesce((select jsonb_object_agg(key, n) from ranked where r <= p_top), '{}'::jsonb),
    coalesce(
      (select jsonb_build_object('other', sum(n)) from ranked where r > p_top having count(*) > 0),
      '{}'::jsonb
    ) || case when p_map ? 'other' then jsonb_build_object('other', (p_map ->> 'other')::bigint) else '{}'::jsonb end
  );
$$;

create or replace function public.ist_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Kolkata')::date;
$$;

-- Today's secret (made on the first visit of the day).
create or replace function public.visitor_salt()
returns table (day date, salt text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.ist_today();
begin
  insert into public.visitor_salts (day, salt)
  values (today, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict on constraint visitor_salts_pkey do nothing;
  return query select s.day, s.salt from public.visitor_salts s where s.day = today;
end;
$$;

-- A page view (`p_view`) and/or steps reached (`p_steps`, the bits above) by a
-- visitor today. New visitors add their source, device and language.
create or replace function public.record_visit(
  p_day date,
  p_visitor text,
  p_view boolean,
  p_steps smallint,
  p_path text,
  p_source text,
  p_device text,
  p_lang text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fresh integer;
  had smallint;
  added smallint;
begin
  if p_day <> public.ist_today() then
    return;
  end if;
  insert into public.site_visitors (day, visitor, steps) values (p_day, p_visitor, 0) on conflict do nothing;
  get diagnostics fresh = row_count;
  select v.steps into had from public.site_visitors v where v.day = p_day and v.visitor = p_visitor for update;
  added := (coalesce(p_steps, 0) & ~had)::smallint;
  if added <> 0 then
    update public.site_visitors set steps = (had | added)::smallint where day = p_day and visitor = p_visitor;
  end if;
  if fresh = 0 and added = 0 and not p_view then
    return;
  end if;
  insert into public.site_days (day) values (p_day) on conflict do nothing;
  update public.site_days d set
    visitors = d.visitors + fresh,
    views = d.views + case when p_view then 1 else 0 end,
    consult = d.consult + case when (added & 1) <> 0 then 1 else 0 end,
    form = d.form + case when (added & 2) <> 0 then 1 else 0 end,
    tool = d.tool + case when (added & 4) <> 0 then 1 else 0 end,
    pages = case when p_view then public.bump_count(d.pages, left(p_path, 100), 300) else d.pages end,
    sources = case when fresh = 1 then public.bump_count(d.sources, left(p_source, 40), 100) else d.sources end,
    devices = case when fresh = 1 then public.bump_count(d.devices, left(p_device, 10), 5) else d.devices end,
    langs = case when fresh = 1 then public.bump_count(d.langs, left(p_lang, 5), 5) else d.langs end
  where d.day = p_day;
end;
$$;

-- The sweep's tidy-up: yesterday's hashes and secret go; finished days keep
-- their top 10; days and payment problems older than 13 months become monthly
-- totals. Returns how many rows went.
create or replace function public.tidy_insights()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.ist_today();
  cutoff date := (date_trunc('month', public.ist_today()::timestamp) - interval '13 months')::date;
  gone integer := 0;
  n integer;
begin
  delete from public.site_visitors where day < today;
  get diagnostics n = row_count; gone := gone + n;
  delete from public.visitor_salts where day < today;

  update public.site_days
     set pages = public.top_counts(pages, 10), sources = public.top_counts(sources, 10), closed = true
   where day < today and not closed;

  insert into public.site_months as m (month, visitors, views, consult, form, tool, pages, sources, devices, langs)
  select date_trunc('month', d.day::timestamp)::date, sum(d.visitors), sum(d.views), sum(d.consult), sum(d.form), sum(d.tool),
         public.top_counts(public.sum_counts(d.pages), 10), public.top_counts(public.sum_counts(d.sources), 10),
         public.sum_counts(d.devices), public.sum_counts(d.langs)
    from public.site_days d
   where d.day < cutoff
   group by 1
  on conflict (month) do update set
    visitors = m.visitors + excluded.visitors,
    views = m.views + excluded.views,
    consult = m.consult + excluded.consult,
    form = m.form + excluded.form,
    tool = m.tool + excluded.tool,
    pages = public.top_counts(public.add_counts(m.pages, excluded.pages), 10),
    sources = public.top_counts(public.add_counts(m.sources, excluded.sources), 10),
    devices = public.add_counts(m.devices, excluded.devices),
    langs = public.add_counts(m.langs, excluded.langs);
  delete from public.site_days where day < cutoff;
  get diagnostics n = row_count; gone := gone + n;

  insert into public.payment_failure_months as m (month, kind, category, provider, method, failures)
  select date_trunc('month', f.at at time zone 'Asia/Kolkata')::date, f.kind, f.category, f.provider, coalesce(f.method, ''), count(*)
    from public.payment_failures f
   where f.at < cutoff::timestamp at time zone 'Asia/Kolkata'
   group by 1, 2, 3, 4, 5
  on conflict (month, kind, category, provider, method) do update set failures = m.failures + excluded.failures;
  delete from public.payment_failures where at < cutoff::timestamp at time zone 'Asia/Kolkata';
  get diagnostics n = row_count; gone := gone + n;
  delete from public.payment_followups where sent_at < cutoff::timestamp at time zone 'Asia/Kolkata';

  return gone;
end;
$$;

revoke execute on function public.note_payment_failure(text, uuid, uuid, text, text, text, text, text, text, text, text, integer) from public, anon, authenticated;
revoke execute on function public.claim_payment_followups(interval, interval, integer) from public, anon, authenticated;
revoke execute on function public.mark_payment_followup(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.visitor_salt() from public, anon, authenticated;
revoke execute on function public.record_visit(date, text, boolean, smallint, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.tidy_insights() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Insights (the dashboard): shared pieces
-- ---------------------------------------------------------------------------

-- A booking that went through (the "New clients" offer's rule).
create or replace function public.went_through(p_status public.booking_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('awaiting_approval', 'confirmed', 'completed', 'no_show');
$$;

-- The start of the day, week (Monday) or month a moment falls in, India time.
create or replace function public.insights_bucket(p_at timestamptz, p_unit text)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc(case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end, p_at at time zone 'Asia/Kolkata')::date;
$$;

-- A session that happened (done, or confirmed and over).
create or replace function public.session_held(p_status public.booking_status, p_ends timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status = 'completed' or (p_status = 'confirmed' and p_ends <= now());
$$;

-- Money that came in during a period, less refunds given in it (owners).
create or replace function public.insights_money_total(p_from timestamptz, p_to timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select (
      coalesce((select sum(p.amount_paise) from public.payments p
                 where p.status in ('captured', 'refunded') and p.captured_at >= p_from and p.captured_at < p_to), 0)
    + coalesce((select sum(b.amount_paise) from public.bookings b
                 where b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') and b.created_at >= p_from and b.created_at < p_to), 0)
    + coalesce((select sum(s.amount_paise) from public.client_subscriptions s
                 where s.paid_by in ('online', 'outside') and s.created_at >= p_from and s.created_at < p_to), 0)
    - coalesce((select sum(r.amount_paise) from public.refunds r
                 where r.status in ('pending', 'processed') and r.created_at >= p_from and r.created_at < p_to), 0)
  )::bigint;
$$;

-- The headline numbers of a period (Overview's tiles and their comparison).
create or replace function public.insights_headline(p_from timestamptz, p_to timestamptz, p_owner boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'bookings', (select count(*) from public.bookings b
                  where b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')),
    'sessions', (select count(*) from public.bookings b
                  where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at)),
    'newClients', (select count(*) from (
                    select b.contact_email from public.bookings b where public.went_through(b.status)
                     group by b.contact_email having min(b.created_at) >= p_from and min(b.created_at) < p_to) n),
    'visitors', (select coalesce(sum(d.visitors), 0) from public.site_days d
                  where d.day >= (p_from at time zone 'Asia/Kolkata')::date and d.day < (p_to at time zone 'Asia/Kolkata')::date)
              + (select coalesce(sum(m.visitors), 0) from public.site_months m
                  where m.month >= (p_from at time zone 'Asia/Kolkata')::date and m.month < (p_to at time zone 'Asia/Kolkata')::date),
    'paymentProblems', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind <> 'dropped'),
    'money', case when p_owner then public.insights_money_total(p_from, p_to) end
  );
$$;

revoke execute on function public.insights_headline(timestamptz, timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.insights_money_total(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_check(p_from timestamptz, p_to timestamptz)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '800 days' then
    raise exception 'bad period' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Overview
-- ---------------------------------------------------------------------------

create or replace function public.insights_overview(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  d_from date := (p_from at time zone 'Asia/Kolkata')::date;
  d_to date := (p_to at time zone 'Asia/Kolkata')::date;
begin
  perform public.insights_check(p_from, p_to);
  return jsonb_build_object(
    'now', public.insights_headline(p_from, p_to, owner),
    'before', public.insights_headline(p_prev_from, p_prev_to, owner),
    'funnel', jsonb_build_object(
      'visitors', (select coalesce(sum(x.visitors), 0) from (select d.visitors from public.site_days d where d.day >= d_from and d.day < d_to
                                                             union all select m.visitors from public.site_months m where m.month >= d_from and m.month < d_to) x),
      'consult', (select coalesce(sum(x.consult), 0) from (select d.consult from public.site_days d where d.day >= d_from and d.day < d_to
                                                           union all select m.consult from public.site_months m where m.month >= d_from and m.month < d_to) x),
      'form', (select coalesce(sum(x.form), 0) from (select d.form from public.site_days d where d.day >= d_from and d.day < d_to
                                                     union all select m.form from public.site_months m where m.month >= d_from and m.month < d_to) x),
      'started', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to),
      'sent', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')),
      'confirmed', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to
                      and (b.status in ('confirmed', 'completed', 'no_show')
                           or exists (select 1 from public.booking_events e where e.booking_id = b.id and e.to_status = 'confirmed'))),
      'held', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to and public.session_held(b.status, b.ends_at)),
      'again', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
                  and exists (select 1 from public.bookings o where o.contact_email = b.contact_email and o.created_at < b.created_at and public.went_through(o.status)))
    ),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'bookings', s.bookings, 'sessions', s.sessions) order by s.bucket)
        from (
          select k.bucket, sum(k.bookings)::integer as bookings, sum(k.sessions)::integer as sessions
            from (
              select public.insights_bucket(b.created_at, p_unit) as bucket, 1 as bookings, 0 as sessions
                from public.bookings b where b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')
              union all
              select public.insights_bucket(b.starts_at, p_unit), 0, 1
                from public.bookings b where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at)
            ) k
           group by k.bucket
        ) s
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------

create or replace function public.insights_bookings(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  return (
    with made as (
      select b.*,
             exists (select 1 from public.booking_events e where e.booking_id = b.id and e.kind = 'auto_declined') as lapsed
        from public.bookings b
       where b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')
    ),
    waited as (
      select extract(epoch from (c.at - coalesce(r.at, m.created_at))) / 3600.0 as hours
        from made m
        join lateral (select min(e.created_at) as at from public.booking_events e
                       where e.booking_id = m.id and e.from_status = 'awaiting_approval' and e.to_status = 'confirmed') c on c.at is not null
        left join lateral (select min(e.created_at) as at from public.booking_events e
                            where e.booking_id = m.id and e.to_status = 'awaiting_approval') r on true
    ),
    held as (
      select b.starts_at from public.bookings b
       where b.starts_at >= p_from and b.starts_at < p_to and (public.session_held(b.status, b.ends_at) or (b.status = 'confirmed' and b.starts_at > now()))
    )
    select jsonb_build_object(
      'total', (select count(*) from made),
      'before', (select count(*) from public.bookings b where b.created_at >= p_prev_from and b.created_at < p_prev_to and b.status not in ('held', 'expired')),
      'statuses', jsonb_build_object(
        'waiting', (select count(*) from made where status = 'awaiting_approval'),
        'upcoming', (select count(*) from made where status = 'confirmed' and ends_at > now()),
        'done', (select count(*) from made where public.session_held(status, ends_at)),
        'noShow', (select count(*) from made where status = 'no_show'),
        'declined', (select count(*) from made where status = 'declined' and not lapsed),
        'lapsed', (select count(*) from made where status = 'declined' and lapsed),
        'cancelled', (select count(*) from made where status = 'cancelled'),
        'refunded', (select count(*) from made where status in ('refund_pending', 'refunded'))
      ),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'made', s.made, 'confirmed', s.confirmed, 'declined', s.declined, 'cancelled', s.cancelled) order by s.bucket)
          from (
            select public.insights_bucket(created_at, p_unit) as bucket,
                   count(*)::integer as made,
                   (count(*) filter (where status in ('confirmed', 'completed', 'no_show')))::integer as confirmed,
                   (count(*) filter (where status = 'declined'))::integer as declined,
                   (count(*) filter (where status in ('cancelled', 'refund_pending', 'refunded')))::integer as cancelled
              from made group by 1
          ) s
      ), '[]'::jsonb),
      'services', coalesce((
        select jsonb_agg(jsonb_build_object('slug', s.slug, 'combo', s.combo, 'count', s.n, 'held', s.held) order by s.n desc, s.slug)
          from (select service_slug as slug, bool_or(combo is not null) as combo, count(*)::integer as n,
                       (count(*) filter (where public.session_held(status, ends_at)))::integer as held
                  from made group by service_slug) s
      ), '[]'::jsonb),
      'ways', jsonb_build_object(
        'website', (select count(*) from made where made_by is null and paid_by = 'online'),
        'free', (select count(*) from made where made_by is null and paid_by = 'free'),
        'credit', (select count(*) from made where paid_by = 'subscription'),
        'team', (select count(*) from made where made_by is not null and paid_by <> 'subscription')
      ),
      'langs', coalesce((select jsonb_object_agg(locale, n) from (select locale, count(*) as n from made group by locale) l), '{}'::jsonb),
      'sources', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.source, 'count', s.n) order by s.n desc, s.source)
          from (select coalesce(source, 'unknown') as source, count(*)::integer as n from made where made_by is null group by 1) s
      ), '[]'::jsonb),
      'heat', coalesce((
        select jsonb_agg(jsonb_build_object('day', h.dow, 'hour', h.hour, 'count', h.n))
          from (select extract(isodow from starts_at at time zone 'Asia/Kolkata')::integer as dow,
                       extract(hour from starts_at at time zone 'Asia/Kolkata')::integer as hour,
                       count(*)::integer as n
                  from held group by 1, 2) h
      ), '[]'::jsonb),
      'leadDays', (select round((percentile_cont(0.5) within group (order by extract(epoch from (starts_at - created_at)) / 86400.0))::numeric, 1) from made),
      'waitHours', (select round((percentile_cont(0.5) within group (order by hours))::numeric, 1) from waited),
      'rescheduled', (select count(*) from public.booking_events e where e.kind = 'rescheduled' and e.created_at >= p_from and e.created_at < p_to)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Money (owners only)
-- ---------------------------------------------------------------------------

create or replace function public.insights_money_parts(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with online as (
    select p.amount_paise from public.payments p
     where p.status in ('captured', 'refunded') and p.captured_at >= p_from and p.captured_at < p_to
  ),
  direct as (
    select b.amount_paise from public.bookings b
     where b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') and b.created_at >= p_from and b.created_at < p_to
  ),
  plans as (
    select s.amount_paise from public.client_subscriptions s
     where s.paid_by in ('online', 'outside') and s.created_at >= p_from and s.created_at < p_to
  ),
  back as (
    select r.amount_paise from public.refunds r
     where r.status in ('pending', 'processed') and r.created_at >= p_from and r.created_at < p_to
  ),
  made as (
    select b.offer_discount_paise, b.gateway_discount_paise from public.bookings b
     where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
  )
  select jsonb_build_object(
    'online', (select coalesce(sum(amount_paise), 0) from online),
    'direct', (select coalesce(sum(amount_paise), 0) from direct),
    'plans', (select coalesce(sum(amount_paise), 0) from plans),
    'refunds', (select coalesce(sum(amount_paise), 0) from back),
    'paidSessions', (select count(*) from online) + (select count(*) from direct),
    'discounts', (select coalesce(sum(offer_discount_paise), 0) from made),
    'gatewayDiscounts', (select coalesce(sum(gateway_discount_paise), 0) from made)
  );
$$;

revoke execute on function public.insights_money_parts(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_money(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  if not public.is_owner() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'now', public.insights_money_parts(p_from, p_to),
    'before', public.insights_money_parts(p_prev_from, p_prev_to),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'online', s.online, 'direct', s.direct, 'plans', s.plans, 'refunds', s.refunds) order by s.bucket)
        from (
          select k.bucket, sum(k.online)::bigint as online, sum(k.direct)::bigint as direct, sum(k.plans)::bigint as plans, sum(k.refunds)::bigint as refunds
            from (
              select public.insights_bucket(p.captured_at, p_unit) as bucket, p.amount_paise as online, 0 as direct, 0 as plans, 0 as refunds
                from public.payments p where p.status in ('captured', 'refunded') and p.captured_at >= p_from and p.captured_at < p_to
              union all
              select public.insights_bucket(b.created_at, p_unit), 0, b.amount_paise, 0, 0
                from public.bookings b where b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') and b.created_at >= p_from and b.created_at < p_to
              union all
              select public.insights_bucket(s.created_at, p_unit), 0, 0, s.amount_paise, 0
                from public.client_subscriptions s where s.paid_by in ('online', 'outside') and s.created_at >= p_from and s.created_at < p_to
              union all
              select public.insights_bucket(r.created_at, p_unit), 0, 0, 0, r.amount_paise
                from public.refunds r where r.status in ('pending', 'processed') and r.created_at >= p_from and r.created_at < p_to
            ) k
           group by k.bucket
        ) s
    ), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('slug', s.slug, 'paise', s.paise, 'count', s.n) order by s.paise desc, s.slug)
        from (
          select b.service_slug as slug, sum(case when b.paid_by = 'outside' then b.amount_paise else p.amount_paise end)::bigint as paise, count(*)::integer as n
            from public.bookings b
            left join public.payments p on p.booking_id = b.id
           where (p.status in ('captured', 'refunded') and p.captured_at >= p_from and p.captured_at < p_to)
              or (b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') and b.created_at >= p_from and b.created_at < p_to)
           group by b.service_slug
        ) s
    ), '[]'::jsonb),
    'refundReasons', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.reason, 'count', s.n, 'paise', s.paise) order by s.paise desc)
        from (select r.reason, count(*)::integer as n, sum(r.amount_paise)::bigint as paise
                from public.refunds r where r.status in ('pending', 'processed') and r.created_at >= p_from and r.created_at < p_to
               group by r.reason) s
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------

create or replace function public.insights_clients(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
begin
  perform public.insights_check(p_from, p_to);
  return (
    with went as (
      select b.contact_email as email, b.created_at, b.locale, b.id, b.contact_name, b.status, b.ends_at,
             row_number() over (partition by b.contact_email order by b.created_at) as nth
        from public.bookings b
       where public.went_through(b.status) and b.created_at < p_to
    ),
    firsts as (select email, created_at, locale from went where nth = 1),
    seconds as (select w.email, w.created_at from went w where w.nth = 2),
    inside as (select * from went where created_at >= p_from),
    top as (
      select i.email,
             (array_agg(i.contact_name order by i.created_at desc))[1] as name,
             count(*)::integer as bookings,
             (count(*) filter (where public.session_held(i.status, i.ends_at)))::integer as sessions
        from inside i group by i.email
       order by count(*) desc, max(i.created_at) desc
       limit 10
    )
    select jsonb_build_object(
      'newNow', (select count(*) from firsts where created_at >= p_from),
      'newBefore', (select count(*) from (
                      select b.contact_email from public.bookings b where public.went_through(b.status)
                       group by b.contact_email having min(b.created_at) >= p_prev_from and min(b.created_at) < p_prev_to) n),
      'active', (select count(distinct email) from inside),
      'returning', (select count(distinct email) from inside where nth > 1),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'new', s.fresh, 'returning', s.back) order by s.bucket)
          from (
            select public.insights_bucket(created_at, p_unit) as bucket,
                   (count(distinct email) filter (where nth = 1))::integer as fresh,
                   (count(distinct email) filter (where nth > 1))::integer as back
              from inside group by 1
          ) s
      ), '[]'::jsonb),
      'everClients', (select count(*) from firsts),
      'repeatClients', (select count(*) from seconds),
      'daysToReturn', (select round((percentile_cont(0.5) within group (order by extract(epoch from (s.created_at - f.created_at)) / 86400.0))::numeric, 0)
                         from seconds s join firsts f on f.email = s.email),
      'langs', coalesce((select jsonb_object_agg(locale, n) from (select locale, count(*) as n from firsts where created_at >= p_from group by locale) l), '{}'::jsonb),
      'top', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'email', t.email, 'name', t.name, 'bookings', t.bookings, 'sessions', t.sessions,
                 'paise', case when owner then (
                   select coalesce(sum(
                     case when p.status in ('captured', 'refunded') then greatest(0, b.amount_paise - p.refunded_paise) else 0 end
                     + case when b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') then b.amount_paise else 0 end), 0)
                     from public.bookings b left join public.payments p on p.booking_id = b.id
                    where b.contact_email = t.email and b.created_at >= p_from and b.created_at < p_to) end)
               order by t.bookings desc, t.sessions desc)
          from top t
      ), '[]'::jsonb),
      'signups', (select count(*) from public.profiles p where p.created_at >= p_from and p.created_at < p_to),
      'added', (select count(*) from public.clients c where c.created_at >= p_from and c.created_at < p_to),
      'loyal', (select public.loyal_count())
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Plans, credits, offers and marketing
-- ---------------------------------------------------------------------------

create or replace function public.insights_plans(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
begin
  perform public.insights_check(p_from, p_to);
  return (
    with given as (
      select s.*,
             (select coalesce(sum((l ->> 'credits')::integer), 0) from jsonb_array_elements(s.snapshot -> 'lines') l)
             + coalesce((select sum(e.credits) from public.subscription_events e where e.subscription_id = s.id and e.kind = 'adjusted'), 0) as credits,
             (select count(*) from public.bookings b where b.subscription_id = s.id and b.status in ('confirmed', 'completed', 'no_show')) as used
        from public.client_subscriptions s
    )
    select jsonb_build_object(
      'active', jsonb_build_object(
        'plans', (select count(*) from given where kind = 'plan' and status = 'active' and starts_at <= now() and ends_at > now()),
        'packs', (select count(*) from given where kind = 'credits' and status = 'active' and starts_at <= now() and ends_at > now())
      ),
      'endingSoon', (select count(*) from given where status = 'active' and ends_at > now() and ends_at <= now() + interval '30 days'),
      'started', jsonb_build_object(
        'plans', (select count(*) from given where kind = 'plan' and created_at >= p_from and created_at < p_to),
        'packs', (select count(*) from given where kind = 'credits' and created_at >= p_from and created_at < p_to),
        'bought', (select count(*) from given where source = 'purchased' and created_at >= p_from and created_at < p_to),
        'paid', (select count(*) from given where paid_by in ('online', 'outside') and created_at >= p_from and created_at < p_to),
        'free', (select count(*) from given where paid_by = 'free' and created_at >= p_from and created_at < p_to)
      ),
      'credits', jsonb_build_object(
        'given', (select coalesce(sum(credits), 0) from given where created_at >= p_from and created_at < p_to),
        'used', (select count(*) from public.bookings b where b.paid_by = 'subscription' and b.status in ('confirmed', 'completed', 'no_show')
                   and b.starts_at >= p_from and b.starts_at < p_to),
        'unused', (select coalesce(sum(greatest(credits - used, 0)), 0) from given where ends_at >= p_from and ends_at < p_to and ends_at <= now())
      ),
      'links', jsonb_build_object(
        'sent', (select count(*) from public.plan_orders o where o.kind = 'credits' and o.pay_by is not null and o.created_at >= p_from and o.created_at < p_to),
        'paid', (select count(*) from public.plan_orders o where o.kind = 'credits' and o.pay_by is not null and o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to),
        'cancelled', (select count(*) from public.plan_orders o where o.kind = 'credits' and o.pay_by is not null and o.status = 'cancelled' and o.created_at >= p_from and o.created_at < p_to),
        'expired', (select count(*) from public.plan_orders o where o.kind = 'credits' and o.pay_by is not null and o.status in ('created', 'failed') and o.pay_by <= now() and o.created_at >= p_from and o.created_at < p_to),
        'waiting', (select count(*) from public.plan_orders o where o.kind = 'credits' and o.pay_by is not null and o.status in ('created', 'failed') and o.pay_by > now() and o.created_at >= p_from and o.created_at < p_to)
      ),
      'checkouts', jsonb_build_object(
        'started', (select count(*) from public.plan_orders o where o.kind = 'plan' and o.created_at >= p_from and o.created_at < p_to),
        'paid', (select count(*) from public.plan_orders o where o.kind = 'plan' and o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to)
      ),
      'paise', case when owner then (select coalesce(sum(amount_paise), 0) from given where paid_by in ('online', 'outside') and created_at >= p_from and created_at < p_to) end,
      'offers', case when owner then coalesce((
        select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'uses', s.uses, 'discount', s.discount, 'paise', s.paise) order by s.uses desc, s.name)
          from (
            select o.id, o.name, count(*)::integer as uses, sum(b.offer_discount_paise)::bigint as discount, sum(b.amount_paise)::bigint as paise
              from public.bookings b join public.offers o on o.id = b.offer_id
             where public.went_through(b.status) and b.created_at >= p_from and b.created_at < p_to
             group by o.id, o.name
             order by count(*) desc
             limit 10
          ) s
      ), '[]'::jsonb) end,
      'marketing', case when owner then jsonb_build_object(
        'subscribers', (select count(*) from public.email_subscribers e where e.subscribed is true),
        'joined', (select count(*) from public.email_subscribers e where e.subscribed is true and e.changed_at >= p_from and e.changed_at < p_to),
        'left', (select count(*) from public.email_subscribers e where e.subscribed is false and e.changed_at >= p_from and e.changed_at < p_to),
        'campaigns', (select count(*) from public.email_campaigns c where c.status = 'sent' and c.finished_at >= p_from and c.finished_at < p_to),
        'emails', (select coalesce(sum(c.sent), 0) from public.email_campaigns c where c.status in ('sent', 'sending', 'cancelled') and c.started_at >= p_from and c.started_at < p_to)
      ) end,
      'reviews', jsonb_build_object(
        'received', (select count(*) from public.reviews r where r.source = 'client' and r.created_at >= p_from and r.created_at < p_to),
        'shown', (select count(*) from public.reviews r where r.status = 'approved')
      ),
      'kundlis', (select count(*) from public.saved_kundlis k where k.created_at >= p_from and k.created_at < p_to)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Website
-- ---------------------------------------------------------------------------

create or replace function public.insights_website(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d_from date := (p_from at time zone 'Asia/Kolkata')::date;
  d_to date := (p_to at time zone 'Asia/Kolkata')::date;
  e_from date := (p_prev_from at time zone 'Asia/Kolkata')::date;
  e_to date := (p_prev_to at time zone 'Asia/Kolkata')::date;
begin
  perform public.insights_check(p_from, p_to);
  return (
    with picked as (
      select d.day, d.visitors, d.views, d.consult, d.form, d.tool, d.pages, d.sources, d.devices, d.langs from public.site_days d where d.day >= d_from and d.day < d_to
      union all
      select m.month, m.visitors, m.views, m.consult, m.form, m.tool, m.pages, m.sources, m.devices, m.langs from public.site_months m where m.month >= d_from and m.month < d_to
    ),
    prev as (
      select d.visitors, d.views, d.consult, d.form, d.tool from public.site_days d where d.day >= e_from and d.day < e_to
      union all
      select m.visitors, m.views, m.consult, m.form, m.tool from public.site_months m where m.month >= e_from and m.month < e_to
    )
    select jsonb_build_object(
      'now', (select jsonb_build_object('visitors', coalesce(sum(visitors), 0), 'views', coalesce(sum(views), 0), 'consult', coalesce(sum(consult), 0),
                                        'form', coalesce(sum(form), 0), 'tool', coalesce(sum(tool), 0)) from picked),
      'before', (select jsonb_build_object('visitors', coalesce(sum(visitors), 0), 'views', coalesce(sum(views), 0), 'consult', coalesce(sum(consult), 0),
                                           'form', coalesce(sum(form), 0), 'tool', coalesce(sum(tool), 0)) from prev),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'visitors', s.visitors, 'views', s.views) order by s.bucket)
          from (select date_trunc(case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end, day::timestamp)::date as bucket,
                       sum(visitors)::integer as visitors, sum(views)::integer as views
                  from picked group by 1) s
      ), '[]'::jsonb),
      'pages', (select public.top_counts(public.sum_counts(pages), 15) from picked),
      'sources', (select public.top_counts(public.sum_counts(sources), 10) from picked),
      'devices', (select public.sum_counts(devices) from picked),
      'langs', (select public.sum_counts(langs) from picked),
      'since', (select least((select min(day) from public.site_days), (select min(month) from public.site_months)))
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment problems
-- ---------------------------------------------------------------------------

-- Whether a booking's or order's payment went through in the end, is still
-- open (it can still be paid), or was lost.
create or replace function public.payment_outcome(p_booking uuid, p_order uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_booking is not null then (
      select case
        when public.went_through(b.status) or b.status in ('declined', 'refund_pending', 'refunded')
          or exists (select 1 from public.payments p where p.booking_id = b.id and p.status in ('authorized', 'captured', 'refunded')) then 'recovered'
        when b.status = 'held' and b.hold_expires_at > now() then 'open'
        when exists (select 1 from public.bookings o where o.contact_email = b.contact_email and o.created_at > b.created_at and public.went_through(o.status)) then 'recovered'
        else 'lost'
      end
      from public.bookings b where b.id = p_booking)
    else (
      select case
        when o.status = 'paid' then 'recovered'
        when o.status = 'cancelled' then 'lost'
        when o.pay_by is not null and o.pay_by > now() then 'open'
        when o.pay_by is null and o.kind = 'plan' and exists (select 1 from public.plan_orders x where x.email = o.email and x.kind = 'plan' and x.status = 'paid' and x.created_at > o.created_at) then 'recovered'
        else 'lost'
      end
      from public.plan_orders o where o.id = p_order)
  end;
$$;

revoke execute on function public.payment_outcome(uuid, uuid) from public, anon, authenticated;

create or replace function public.insights_payment_counts(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'errors', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind = 'error'),
    'dropped', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind = 'dropped'),
    'notOpened', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind = 'not_opened'),
    'paid', (select count(*) from public.payments p where p.status in ('authorized', 'captured', 'refunded') and coalesce(p.authorized_at, p.captured_at, p.created_at) >= p_from and coalesce(p.authorized_at, p.captured_at, p.created_at) < p_to)
          + (select count(*) from public.plan_orders o where o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to)
  );
$$;

revoke execute on function public.insights_payment_counts(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_payments(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  return (
    with tries as (
      select f.* from public.payment_failures f where f.at >= p_from and f.at < p_to
    ),
    subjects as (
      select t.booking_id, t.plan_order_id, public.payment_outcome(t.booking_id, t.plan_order_id) as outcome
        from tries t group by t.booking_id, t.plan_order_id
    ),
    paid as (
      select (select count(*) from public.payment_failures f where f.booking_id = p.booking_id and f.kind = 'error') as failed
        from public.payments p
       where p.status in ('authorized', 'captured', 'refunded') and coalesce(p.authorized_at, p.captured_at, p.created_at) >= p_from and coalesce(p.authorized_at, p.captured_at, p.created_at) < p_to
      union all
      select (select count(*) from public.payment_failures f where f.plan_order_id = o.id and f.kind = 'error')
        from public.plan_orders o where o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to
    )
    select jsonb_build_object(
      'now', public.insights_payment_counts(p_from, p_to),
      'before', public.insights_payment_counts(p_prev_from, p_prev_to),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'errors', s.errors, 'dropped', s.dropped, 'notOpened', s.not_opened) order by s.bucket)
          from (select public.insights_bucket(at, p_unit) as bucket,
                       (count(*) filter (where kind = 'error'))::integer as errors,
                       (count(*) filter (where kind = 'dropped'))::integer as dropped,
                       (count(*) filter (where kind = 'not_opened'))::integer as not_opened
                  from tries group by 1) s
      ), '[]'::jsonb),
      'categories', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.category, 'count', s.n) order by s.n desc, s.category)
          from (select category, count(*)::integer as n from tries group by category) s
      ), '[]'::jsonb),
      'gateways', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.provider, 'errors', s.errors, 'dropped', s.dropped, 'notOpened', s.not_opened) order by s.errors desc, s.provider)
          from (select coalesce(nullif(provider, ''), 'unknown') as provider,
                       (count(*) filter (where kind = 'error'))::integer as errors,
                       (count(*) filter (where kind = 'dropped'))::integer as dropped,
                       (count(*) filter (where kind = 'not_opened'))::integer as not_opened
                  from tries group by 1) s
      ), '[]'::jsonb),
      'methods', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.method, 'count', s.n) order by s.n desc, s.method)
          from (select coalesce(method, 'unknown') as method, count(*)::integer as n from tries where kind = 'error' group by 1) s
      ), '[]'::jsonb),
      'outcomes', jsonb_build_object(
        'recovered', (select count(*) from subjects where outcome = 'recovered'),
        'open', (select count(*) from subjects where outcome = 'open'),
        'lost', (select count(*) from subjects where outcome = 'lost')
      ),
      'tries', jsonb_build_object(
        'one', (select count(*) from paid where failed = 0),
        'two', (select count(*) from paid where failed = 1),
        'more', (select count(*) from paid where failed >= 2)
      ),
      'older', (select coalesce(sum(m.failures), 0) from public.payment_failure_months m
                 where m.month >= (p_from at time zone 'Asia/Kolkata')::date and m.month < (p_to at time zone 'Asia/Kolkata')::date)
    )
  );
end;
$$;

-- One page of who had payment problems, newest first, each with every try.
-- `p_outcome`: all, lost, open or recovered.
create or replace function public.insights_payment_problems(p_from timestamptz, p_to timestamptz, p_outcome text default 'all', p_limit integer default 20, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
begin
  perform public.insights_check(p_from, p_to);
  return (
    with subjects as (
      select f.booking_id, f.plan_order_id, max(f.at) as last_at, public.payment_outcome(f.booking_id, f.plan_order_id) as outcome
        from public.payment_failures f
       where f.at >= p_from and f.at < p_to
       group by f.booking_id, f.plan_order_id
    ),
    kept as (
      select s.*, count(*) over () as total from subjects s
       where coalesce(p_outcome, 'all') = 'all' or s.outcome = p_outcome
       order by s.last_at desc
       limit least(greatest(coalesce(p_limit, 20), 1), 100)
      offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', coalesce((select max(total) from kept), 0),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'bookingId', k.booking_id,
                 'orderId', k.plan_order_id,
                 'what', case when k.booking_id is not null then 'booking' when o.kind = 'credits' then 'credits' else 'plan' end,
                 'service', b.service_slug,
                 'plan', coalesce(o.snapshot -> 'name' ->> 'en', o.snapshot ->> 'name'),
                 'startsAt', b.starts_at,
                 'email', coalesce(b.contact_email, o.email),
                 'name', coalesce(b.contact_name, nullif(o.contact_name, ''), split_part(coalesce(b.contact_email, o.email), '@', 1)),
                 'phone', coalesce(nullif(b.contact_phone, ''), nullif(o.contact_phone, '')),
                 'locale', coalesce(b.locale, o.locale, 'en'),
                 'paise', case when owner then coalesce(b.amount_paise, o.amount_paise) end,
                 'outcome', k.outcome,
                 'lastAt', k.last_at,
                 'followedUp', (select u.sent_at from public.payment_followups u where u.outcome = 'emailed'
                                  and (u.booking_id = k.booking_id or u.plan_order_id = k.plan_order_id)),
                 'tries', (select jsonb_agg(jsonb_build_object('at', f.at, 'kind', f.kind, 'category', f.category, 'provider', nullif(f.provider, ''),
                                                               'method', f.method, 'code', f.code, 'reason', f.reason, 'source', f.source) order by f.at)
                             from public.payment_failures f
                            where f.booking_id is not distinct from k.booking_id and f.plan_order_id is not distinct from k.plan_order_id)
               ) order by k.last_at desc)
          from kept k
          left join public.bookings b on b.id = k.booking_id
          left join public.plan_orders o on o.id = k.plan_order_id
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke execute on function public.went_through(public.booking_status) from public, anon;
revoke execute on function public.insights_check(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.insights_overview(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_bookings(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_money(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_clients(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_plans(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_website(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_payments(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.insights_payment_problems(timestamptz, timestamptz, text, integer, integer) from public, anon;
grant execute on function public.insights_overview(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_bookings(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_money(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_clients(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_plans(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_website(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_payments(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.insights_payment_problems(timestamptz, timestamptz, text, integer, integer) to authenticated;
