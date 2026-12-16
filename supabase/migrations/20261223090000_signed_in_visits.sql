-- Signed-in visits (docs/dashboard/insights-tracking.md → Signed-in visits):
-- a visit made while a client is signed in is linked to their account, so a
-- client's page in the dashboard shows what they looked at.
--
-- * `visit_people`: one row per visit linked to an account: the visit's ID
--   and the account's ID, never the email (the dashboard looks that up from
--   the profile, so a changed email or a deleted account leaves no copy here).
--   Its own table, because the website links the visit as soon as it knows
--   who is signed in, possibly before the visit's first beacon arrives.
-- * `link_visit()`: the website calls it, signed in. The account comes from
--   the session (`auth.uid()`), never from what the browser says, so nobody
--   can put visits under someone else. Staff are never linked (nor tracked),
--   the first account to link a visit keeps it, and an account links at most
--   30 visits a day.
-- * `client_visits()`: a client's latest linked visits, for owners and the
--   team (no money in it).
-- * Kept like every visit: `tidy_insights()` deletes links older than 90
--   days, and a deleted account takes its links with it (the visits stay,
--   anonymous).

create table public.visit_people (
  visit uuid primary key,
  person uuid not null references public.profiles (id) on delete cascade,
  -- The India day it was linked.
  day date not null default public.ist_today(),
  at timestamptz not null default now()
);

comment on table public.visit_people is
  'Visits made while a client was signed in: the visit and the account (never the email). Linked by link_visit(), read through client_visits(); kept 90 days.';

create index visit_people_person_idx on public.visit_people (person, day);
create index visit_people_day_idx on public.visit_people (day);

alter table public.visit_people enable row level security;
revoke all on table public.visit_people from anon, authenticated;

-- The signed-in person's visit (the website's `JourneyTracker`, once a visit).
create or replace function public.link_visit(p_visit uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  linked integer;
begin
  if me is null or p_visit is null or public.is_admin() then
    return false;
  end if;
  if not exists (select 1 from public.profiles where id = me) then
    return false;
  end if;
  if (select count(*) from public.visit_people where person = me and day = public.ist_today()) >= 30 then
    return false;
  end if;
  insert into public.visit_people (visit, person) values (p_visit, me) on conflict (visit) do nothing;
  get diagnostics linked = row_count;
  return linked > 0 or exists (select 1 from public.visit_people where visit = p_visit and person = me);
end;
$$;

-- A client's latest visits made while signed in (the 20 newest kept), with
-- where each came from, its pages and steps, and the booking it led to.
create or replace function public.client_visits(p_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x.item order by x.started_at desc)
      from (
        select v.started_at,
               jsonb_build_object(
                 'id', v.id, 'startedAt', v.started_at, 'lastAt', v.last_at,
                 'source', v.source, 'medium', v.medium, 'campaign', v.campaign, 'content', v.content,
                 'link', v.link, 'linkName', l.name,
                 'landing', v.landing, 'device', v.device, 'city', v.city,
                 'views', v.views, 'steps', v.steps, 'events', v.events,
                 'booking', (select jsonb_build_object('id', b.id, 'reference', b.reference)
                               from public.bookings b where b.visit_id = v.id order by b.created_at limit 1)
               ) as item
          from public.visit_people p
          join public.profiles pr on pr.id = p.person
          join public.site_visits v on v.id = p.visit
          left join public.marketing_links l on l.id = v.link
         where lower(pr.email) = lower(trim(p_email))
         order by v.started_at desc
         limit 20
      ) x
  ), '[]'::jsonb);
end;
$$;

-- The sweep's tidy-up, as in 20261222090000_marketing_links.sql, now also
-- deleting signed-in links older than 90 days (like the visits themselves).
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
  d date;
begin
  for d in
    select g::date
      from generate_series(today - 90, today, interval '1 day') g
     where exists (select 1 from public.site_visits v where v.day = g::date)
       and (g::date = today
            or not exists (select 1 from public.site_days s where s.day = g::date)
            or exists (select 1 from public.site_days s where s.day = g::date and not s.closed
                         and exists (select 1 from public.site_visits v where v.day = g::date and v.last_at > s.rolled_at)))
  loop
    perform public.roll_site_day(d);
    perform public.roll_link_day(d);
  end loop;
  update public.site_days set closed = true where not closed and day < today - 1;

  perform public.copy_journeys();

  delete from public.site_visits where day < today - 90;
  get diagnostics n = row_count; gone := gone + n;
  delete from public.visit_people where day < today - 90;
  get diagnostics n = row_count; gone := gone + n;
  delete from public.site_days where day < (today - interval '5 years')::date;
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
  delete from public.payment_reminders where at < cutoff::timestamp at time zone 'Asia/Kolkata';

  return gone;
end;
$$;

revoke execute on function public.link_visit(uuid) from public, anon;
revoke execute on function public.client_visits(text) from public, anon;
grant execute on function public.link_visit(uuid) to authenticated;
grant execute on function public.client_visits(text) to authenticated;
