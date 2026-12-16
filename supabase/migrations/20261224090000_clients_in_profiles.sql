-- Clients live in their profile only (docs/supabase/SKILL.md → Profiles and
-- the team's clients). Replaces the separate `clients` table of
-- 20261215090000_clients.sql.
--
-- * profiles.added_by / added_by_name / added_at: a client the team added (Add
--   client, or typed in while booking for them or giving them a plan; added_at
--   says they were, added_by is null once that person leaves the team). The
--   backend makes such a client's sign-in account (Supabase Auth's admin API:
--   no email, no password) and fills its profile; they sign in later with
--   Google or a code and find everything there.
-- * Clients already on `clients` with an account are folded into their profile
--   now (empty fields only, as before). The rest stay on `clients` until the
--   backend's sweep makes their account (accounts can't be made in SQL); a
--   later migration drops the table once it's empty.
-- * The Clients list, the pickers and Insights read profiles.
-- * Authentication → Users shows each profile's name and phone: a trigger
--   copies them to auth.users (user_metadata `name` / `full_name`, `phone`).
--   Supabase allows a phone on one account only: the first account with a
--   number gets it, a later one sharing it keeps it on the profile only.
-- * client_account(): whether a client's account was ever signed in to.

-- ---------------------------------------------------------------------------
-- Profiles remember who on the team added the client
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column added_by uuid references auth.users (id) on delete set null,
  add column added_by_name text check (added_by_name is null or char_length(added_by_name) <= 254),
  add column added_at timestamptz;

comment on column public.profiles.added_by is
  'Who on the team added this client (Add client, or booking for them or giving them a plan); null when they signed up themselves.';
comment on column public.profiles.added_by_name is 'Who added them, as the team knows them (their name, else email), kept if they leave the team.';
comment on column public.profiles.added_at is
  'When the team added them (null: never). An account the team made has it at or before the account''s created_at, so Insights doesn''t count it as a sign-up.';

-- ---------------------------------------------------------------------------
-- Authentication → Users shows the profile's name and phone
-- ---------------------------------------------------------------------------

-- A profile's phone as Supabase Auth keeps one: digits with the country code,
-- no "+" ("+91 98765 43210" → "919876543210"; an older 10-digit number saved
-- without a code is Indian). Null when there's no usable number.
create or replace function public.auth_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when char_length(d) = 10 then '91' || d
           when char_length(d) between 8 and 15 then d
         end
    from (select ltrim(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '0') as d) digits;
$$;

-- Copies the profile's name and phone onto its sign-in account. The phone only
-- when no other account has it (Supabase allows one account per number).
-- Never stops a profile from saving: a problem is only a warning.
create or replace function public.sync_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted_name text := nullif(btrim(new.full_name), '');
  wanted_phone text := public.auth_phone(new.phone);
begin
  begin
    if wanted_name is not null then
      update auth.users u
         set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('name', wanted_name, 'full_name', wanted_name)
       where u.id = new.id
         and (u.raw_user_meta_data ->> 'name' is distinct from wanted_name or u.raw_user_meta_data ->> 'full_name' is distinct from wanted_name);
    end if;
    update auth.users u
       set phone = wanted_phone
     where u.id = new.id
       and u.phone is distinct from wanted_phone
       and (wanted_phone is null or not exists (select 1 from auth.users o where o.phone = wanted_phone and o.id <> new.id));
  exception when others then
    raise warning 'sign-in account not updated from the profile: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke execute on function public.sync_auth_user() from public, anon, authenticated;

create trigger profiles_sync_auth_user
  after insert or update of full_name, phone on public.profiles
  for each row execute function public.sync_auth_user();

-- ---------------------------------------------------------------------------
-- The team's saved clients move into profiles
-- ---------------------------------------------------------------------------

-- Those with an account: the profile's empty fields from the record (unless
-- they were filled from it already), and who added them.
update public.profiles p
   set full_name = case when c.filled_profile_at is null and btrim(p.full_name) = '' then c.name else p.full_name end,
       phone = case when c.filled_profile_at is null and btrim(p.phone) = '' then c.phone else p.phone end,
       gender = case when c.filled_profile_at is null then coalesce(p.gender, c.gender) else p.gender end,
       birth_details = case when c.filled_profile_at is null then coalesce(p.birth_details, c.birth_details) else p.birth_details end,
       added_by = coalesce(p.added_by, c.added_by),
       added_by_name = coalesce(p.added_by_name, c.added_by_name),
       added_at = coalesce(p.added_at, c.created_at)
  from public.clients c
 where c.email = p.email;

delete from public.clients c where exists (select 1 from public.profiles p where p.email = c.email);

comment on table public.clients is
  'Retired (20261224090000_clients_in_profiles.sql): rows still here wait for the backend to make their account; dropped once empty.';

-- Every account's name and phone onto Authentication → Users now; older
-- accounts first, so the first one with a shared number keeps it.
update auth.users u
   set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('name', btrim(p.full_name), 'full_name', btrim(p.full_name))
  from public.profiles p
 where p.id = u.id
   and btrim(p.full_name) <> ''
   and (u.raw_user_meta_data ->> 'name' is distinct from btrim(p.full_name) or u.raw_user_meta_data ->> 'full_name' is distinct from btrim(p.full_name));

do $$
declare
  r record;
begin
  for r in
    select p.id, public.auth_phone(p.phone) as phone
      from public.profiles p
     where public.auth_phone(p.phone) is not null
     order by p.created_at, p.id
  loop
    update auth.users u
       set phone = r.phone
     where u.id = r.id
       and u.phone is distinct from r.phone
       and not exists (select 1 from auth.users o where o.phone = r.phone and o.id <> r.id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Signing in no longer fills the profile from a separate record
-- ---------------------------------------------------------------------------

create or replace function public.attach_guest_bookings(p_user uuid, p_email text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  attached integer;
begin
  if p_user is null or coalesce(btrim(p_email), '') = '' then
    return 0;
  end if;
  update public.bookings
    set user_id = p_user
    where user_id is null
      and contact_email = lower(btrim(p_email));
  get diagnostics attached = row_count;
  return attached;
end;
$$;

drop function public.fill_profile_from_client(uuid, text);

-- ---------------------------------------------------------------------------
-- Whether a client's account was ever signed in to (the client's page)
-- ---------------------------------------------------------------------------

-- 'used' (signed in at least once), 'ready' (made by the team, never signed
-- in), or null (no account, or not on the team).
create or replace function public.client_account(p_email text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when u.last_sign_in_at is null then 'ready' else 'used' end
    from public.profiles p
    join auth.users u on u.id = p.id
   where public.is_admin()
     and p.email = lower(btrim(p_email))
   limit 1;
$$;

revoke execute on function public.client_account(text) from public, anon;
grant execute on function public.client_account(text) to authenticated;

-- ---------------------------------------------------------------------------
-- The Clients list: booked, added (their profile), or holding a plan
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_clients(
  p_query text default null,
  p_sort text default 'recent',
  p_answer text default 'all',
  p_type text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  email text,
  name text,
  phone text,
  locale text,
  bookings integer,
  sessions integer,
  upcoming timestamptz,
  last_session timestamptz,
  first_booked timestamptz,
  paid_paise bigint,
  services text[],
  answer text,
  loyal boolean,
  loyal_by_owner boolean,
  tag_ids uuid[],
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  pattern text := public.contains_pattern(p_query);
  digits text := public.digits_pattern(p_query);
  tag uuid := case when p_type ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_type::uuid end;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with found as (
    select distinct b.contact_email as email
      from public.bookings b
     where pattern is not null
       and (public.booking_search_text(b.contact_name, b.contact_email, b.contact_phone, b.reference, b.offer_label, b.gateway_offer, b.gateway_offer_details ->> 'code') like pattern
            or (digits is not null and public.booking_search_text(b.contact_name, b.contact_email, b.contact_phone, b.reference, b.offer_label, b.gateway_offer, b.gateway_offer_details ->> 'code') like digits))
    union
    select pr.email
      from public.profiles pr
     where pattern is not null
       and (public.booking_search_text(pr.full_name, pr.email, pr.phone, null, null, null, null) like pattern
            or (digits is not null and public.booking_search_text(pr.full_name, pr.email, pr.phone, null, null, null, null) like digits))
    union
    select s.email
      from public.client_subscriptions s
     where pattern is not null
       and public.booking_search_text(s.contact_name, s.email, null, null, null, null, null) like pattern
  ),
  booked as (
    select b.contact_email as email,
           (array_agg(b.contact_name order by b.created_at desc))[1] as name,
           (array_agg(b.contact_phone order by b.created_at desc))[1] as phone,
           (array_agg(b.locale order by b.created_at desc))[1] as locale,
           count(*)::integer as bookings,
           (count(*) filter (where b.status = 'completed' or (b.status = 'confirmed' and b.ends_at <= now())))::integer as sessions,
           min(b.starts_at) filter (where b.status = 'confirmed' and b.starts_at > now()) as upcoming,
           max(b.starts_at) filter (where b.status = 'completed' or (b.status = 'confirmed' and b.ends_at <= now())) as last_session,
           min(b.created_at) as first_booked,
           sum(
             case when p.status in ('captured', 'refunded') then greatest(0, b.amount_paise - p.refunded_paise) else 0 end
             + case when b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') then b.amount_paise else 0 end
           )::bigint as paid,
           array_agg(b.service_slug order by b.created_at desc) as services
      from public.bookings b
      left join public.payments p on p.booking_id = b.id
     where b.status not in ('held', 'expired')
       and (pattern is null or b.contact_email in (select found.email from found))
     group by b.contact_email
  ),
  people as (
    select booked.email from booked
    union
    select pr.email from public.profiles pr where pr.added_at is not null and (pattern is null or pr.email in (select found.email from found))
    union
    select s.email from public.client_subscriptions s where pattern is null or s.email in (select found.email from found)
  ),
  summed as (
    select p.email,
           coalesce(bk.name, c.name, nullif(sub.contact_name, ''), split_part(p.email, '@', 1)) as name,
           coalesce(bk.phone, c.phone, '') as phone,
           coalesce(bk.locale, c.locale, sub.locale, 'en') as locale,
           coalesce(bk.bookings, 0) as bookings,
           coalesce(bk.sessions, 0) as sessions,
           bk.upcoming,
           bk.last_session,
           coalesce(bk.first_booked, c.added_at, sub.created_at) as first_booked,
           coalesce(bk.paid, 0)::bigint as paid,
           coalesce(bk.services, '{}'::text[]) as services
      from people p
      left join booked bk on bk.email = p.email
      left join lateral (
        select nullif(btrim(pr.full_name), '') as name, nullif(pr.phone, '') as phone, pr.locale, pr.added_at
          from public.profiles pr
         where pr.email = p.email
         limit 1
      ) c on true
      left join lateral (
        select s.contact_name, s.locale, s.created_at
          from public.client_subscriptions s
         where s.email = p.email
         order by s.created_at
         limit 1
      ) sub on true
  ),
  typed as (
    select s.*,
           sub.subscribed,
           coalesce(l.loyal, s.sessions >= 10) as is_loyal,
           l.loyal is not null as by_owner,
           coalesce((select array_agg(m.tag_id) from public.client_tag_members m where m.email = s.email), '{}'::uuid[]) as tags
      from summed s
      left join public.email_subscribers sub on sub.email = s.email
      left join public.client_loyalty l on l.email = s.email
  ),
  kept as (
    select t.*
      from typed t
     where (not owner or coalesce(p_answer, 'all') = 'all' or (p_answer = 'subscribed') = (t.subscribed is true))
       and (coalesce(p_type, '') = '' or (p_type = 'loyal' and t.is_loyal) or (tag is not null and tag = any (t.tags)))
  )
  select k.email, k.name, k.phone, k.locale, k.bookings, k.sessions, k.upcoming, k.last_session, k.first_booked,
         case when owner then k.paid end,
         k.services,
         case when not owner then null when k.subscribed is true then 'yes' when k.subscribed is false then 'no' else 'notAsked' end,
         k.is_loyal, k.by_owner, k.tags,
         count(*) over ()
    from kept k
   order by
     case when p_sort = 'paid' and owner then k.paid end desc nulls last,
     case when p_sort = 'sessions' then k.sessions end desc nulls last,
     case when p_sort = 'sessions' then k.bookings end desc nulls last,
     coalesce(k.upcoming, k.last_session, k.first_booked) desc,
     k.email
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who can be picked (tags, hand-picked campaigns, offers)
-- ---------------------------------------------------------------------------

create or replace function public.marketing_people()
returns table (email text, name text, answer text)
language sql
stable
security definer
set search_path = ''
as $$
  with booked as (
    select distinct on (b.contact_email) b.contact_email as email, b.contact_name as name
      from public.bookings b
     where b.status not in ('held', 'expired') or b.made_by is not null
     order by b.contact_email, b.created_at desc
  ),
  planned as (
    select distinct on (s.email) s.email, nullif(s.contact_name, '') as name
      from public.client_subscriptions s
     order by s.email, s.created_at desc
  ),
  everyone as (
    select booked.email from booked
    union
    select pr.email from public.profiles pr where pr.added_at is not null
    union
    select planned.email from planned
    union
    select s.email from public.email_subscribers s where s.subscribed is not null
    union
    select m.email from public.client_tag_members m
  )
  select e.email,
         coalesce(booked.name, c.name, planned.name, s.name, '') as name,
         case s.subscribed when true then 'yes' when false then 'no' else 'notAsked' end as answer
    from everyone e
    left join booked on booked.email = e.email
    left join lateral (
      select nullif(btrim(pr.full_name), '') as name from public.profiles pr where pr.email = e.email limit 1
    ) c on true
    left join planned on planned.email = e.email
    left join public.email_subscribers s on s.email = e.email;
$$;

-- ---------------------------------------------------------------------------
-- Insights → Clients: sign-ups are accounts the clients made (not the team's, nor
-- one the team had added first); added from profiles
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
      'signups', (select count(*) from public.profiles p where (p.added_at is null or p.added_at > p.created_at) and p.created_at >= p_from and p.created_at < p_to),
      'added', (select count(*) from public.profiles p where p.added_at >= p_from and p.added_at < p_to),
      'loyal', (select public.loyal_count())
    )
  );
end;
$$;
