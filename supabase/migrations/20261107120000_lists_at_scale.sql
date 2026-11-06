-- Lists at scale (docs/supabase/SKILL.md → Lists at scale).
--
-- The dashboard used to read whole tables into the browser and sort, search
-- and add up there. Supabase's API returns at most 1,000 rows per request
-- (`max_rows`), so past that lists, counts and campaign audiences went
-- silently short. Here the database does the work: each list comes a page at
-- a time with its search, filters and totals, and the backend asks the
-- database for audiences and counts instead of reading every row.
--
-- Everything the dashboard calls checks who is asking (team or owners), and
-- returns money and email answers only to owners, as the tables' own rules
-- do. Functions only the backend calls are for the secret key alone.

-- ---------------------------------------------------------------------------
-- Search: trigram indexes, so "contains" searches stay fast at any size
-- ---------------------------------------------------------------------------

create schema if not exists extensions;
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_trgm') then
    create extension pg_trgm with schema extensions;
  end if;
end;
$$;

-- What a booking is found by, in one lowercase text: name, email, reference,
-- our offer's label, the gateway's offer (its label and code) and the phone's
-- digits. Immutable, so it can be indexed.
create or replace function public.booking_search_text(
  p_name text,
  p_email text,
  p_phone text,
  p_reference text,
  p_offer text,
  p_gateway text,
  p_gateway_code text
)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(
    coalesce(p_name, '') || ' ' || coalesce(p_email, '') || ' ' || coalesce(p_reference, '') || ' ' ||
    coalesce(p_offer, '') || ' ' || coalesce(p_gateway, '') || ' ' || coalesce(p_gateway_code, '') || ' ' ||
    regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
  );
$$;

-- "%text%" for LIKE from what someone typed (its own % and _ taken literally), or null for nothing typed.
create or replace function public.contains_pattern(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when btrim(coalesce(p_text, '')) = '' then null
    else '%' || replace(replace(replace(lower(btrim(p_text)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  end;
$$;

-- The same for a phone number typed with spaces, dashes or a + ("+91 98765-43210"):
-- its digits, when there are at least three (plain digits are found as they are).
create or replace function public.digits_pattern(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when btrim(coalesce(p_text, '')) ~ '^[0-9 +().-]+$'
     and btrim(p_text) ~ '[^0-9]'
     and char_length(regexp_replace(p_text, '\D', '', 'g')) >= 3
    then '%' || regexp_replace(p_text, '\D', '', 'g') || '%'
  end;
$$;

revoke execute on function public.booking_search_text(text, text, text, text, text, text, text), public.contains_pattern(text), public.digits_pattern(text) from public, anon, authenticated;

-- The indexes use the extension's operator class wherever Supabase installed it.
do $$
declare
  ext text := (select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_trgm');
begin
  execute format(
    'create index bookings_search_idx on public.bookings using gin (public.booking_search_text(contact_name, contact_email, contact_phone, reference, offer_label, gateway_offer, gateway_offer_details ->> %L) %I.gin_trgm_ops)',
    'code', ext
  );
  execute format('create index email_subscribers_search_idx on public.email_subscribers using gin ((lower(email || %L || coalesce(name, %L))) %I.gin_trgm_ops)', ' ', '', ext);
end;
$$;

-- Each tab's order, and a client's bookings.
create index bookings_status_starts_idx on public.bookings (status, starts_at, id);
create index bookings_email_created_idx on public.bookings (contact_email, created_at desc);
create index email_subscribers_changed_idx on public.email_subscribers (changed_at desc) where subscribed is not null;
create index email_campaign_sends_campaign_idx on public.email_campaign_sends (campaign_id, status, sent_at);
create index client_tag_members_tag_idx on public.client_tag_members (tag_id, email);

-- ---------------------------------------------------------------------------
-- Shared rules (used by the functions below; nobody calls them directly)
-- ---------------------------------------------------------------------------

-- Who is Loyal (src/lib/clients/loyalty.ts): 10 sessions held (completed, or
-- confirmed and over), unless an owner decided otherwise.
create or replace function public.loyal_email_set()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select s.email
    from (
      select b.contact_email as email, count(*) as held
        from public.bookings b
       where b.status = 'completed' or (b.status = 'confirmed' and b.ends_at <= now())
       group by b.contact_email
    ) s
    left join public.client_loyalty l on l.email = s.email
   where coalesce(l.loyal, s.held >= 10)
  union
  select l.email from public.client_loyalty l where l.loyal;
$$;

-- Everyone who could get a campaign or be picked: everyone who booked (named
-- as on their latest booking), said yes or no to emails, or has a tag.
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
  everyone as (
    select booked.email from booked
    union
    select s.email from public.email_subscribers s where s.subscribed is not null
    union
    select m.email from public.client_tag_members m
  )
  select e.email,
         coalesce(booked.name, s.name, '') as name,
         case s.subscribed when true then 'yes' when false then 'no' else 'notAsked' end as answer
    from everyone e
    left join booked on booked.email = e.email
    left join public.email_subscribers s on s.email = e.email;
$$;

-- A campaign's group (before anyone's answer counts): everyone booked or
-- subscribed, the Loyal clients, a tag's clients, or those picked by hand.
create or replace function public.campaign_group(p_audience text, p_tag_id uuid, p_chosen text[])
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select p.email from public.marketing_people() p where p_audience = 'all'
  union
  select l from public.loyal_email_set() l where p_audience = 'loyal'
  union
  select m.email from public.client_tag_members m where p_audience = 'tag' and m.tag_id = p_tag_id
  union
  select lower(btrim(c)) from unnest(coalesce(p_chosen, '{}'::text[])) c where p_audience = 'chosen' and c like '%_@_%';
$$;

-- Who of a group gets the campaign: for everyone and Loyal, those who said
-- yes; for a tag and picked clients, everyone but those who said no.
create or replace function public.campaign_getting(p_audience text, p_tag_id uuid, p_chosen text[])
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select g.email
    from public.campaign_group(p_audience, p_tag_id, p_chosen) as g(email)
    left join public.email_subscribers s on s.email = g.email
   where case when p_audience in ('tag', 'chosen') then s.subscribed is distinct from false else s.subscribed is true end;
$$;

revoke execute on function public.loyal_email_set(), public.marketing_people(), public.campaign_group(text, uuid, text[]), public.campaign_getting(text, uuid, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Bookings (the Bookings page): a tab or a search, a page at a time
-- ---------------------------------------------------------------------------

-- One page of bookings, as the team may see them (amounts and payments come
-- from `booking_amounts()` and `payments`, for owners). Tabs as the page
-- shows them: requests (by deadline), upcoming (soonest first), past and
-- cancelled (latest first); a search looks through all of them (latest
-- first). The next page starts after the last row's `sort_at` and id.
create or replace function public.dashboard_bookings(
  p_tab text default 'requests',
  p_query text default null,
  p_after_at timestamptz default null,
  p_after_id uuid default null,
  p_limit integer default 50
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
  sort_at timestamptz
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
    -- A payment link the team sent waits with the sessions to come.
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
            b.hold_expires_at, b.offer_id, b.offer_label, b.gateway_offer, %1$s
       from public.bookings b
      where (b.status not in (''held'', ''expired'') or b.made_by is not null)
        and (%2$s)
        and ($3 is null or (%1$s, b.id) %3$s ($3, $4))
      order by %1$s %4$s, b.id %4$s
      limit $5',
    sort_key, condition, case when ascending then '>' else '<' end, case when ascending then 'asc' else 'desc' end
  )
  using pattern, digits, p_after_at, p_after_id, least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- How many bookings each tab holds.
create or replace function public.dashboard_booking_counts()
returns table (requests bigint, upcoming bigint, past bigint, closed bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select count(*) filter (where b.status = 'awaiting_approval'),
         count(*) filter (where b.status in ('confirmed', 'held') and b.ends_at >= now()),
         count(*) filter (where b.status in ('completed', 'no_show') or (b.status in ('confirmed', 'held') and b.ends_at < now())),
         count(*) filter (where b.status in ('declined', 'cancelled', 'refund_pending', 'refunded', 'expired'))
    from public.bookings b
   where b.status not in ('held', 'expired') or b.made_by is not null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clients (the Clients page, New booking's search)
-- ---------------------------------------------------------------------------

-- Everyone who booked, by email: sessions, what they paid (owners; null for
-- the team), their next or last session, Loyal and tags, and their answer
-- about emails (owners). Search looks through every booking of theirs (name,
-- email, phone, reference). Sorted by latest activity, what they paid
-- (owners) or sessions; `total` is how many match.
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
  ),
  summed as (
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
-- Picking clients (campaigns, offers, tags): owners
-- ---------------------------------------------------------------------------

-- A page of everyone who could be picked, by name, with their answer about
-- emails. `p_only`: just these emails (those already picked). `p_tag`: say
-- who is in that tag; with `p_in_tag_only`, just them. `total` is how many
-- match; `everyone` how many there are; `tag_size` the tag's members.
create or replace function public.dashboard_people(
  p_query text default null,
  p_only text[] default null,
  p_tag uuid default null,
  p_in_tag_only boolean default false,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (email text, name text, answer text, in_tag boolean, total bigint, everyone bigint, tag_size bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with people as (
    select p.email, p.name, p.answer,
           (p_tag is not null and exists (select 1 from public.client_tag_members m where m.tag_id = p_tag and m.email = p.email)) as in_tag
      from public.marketing_people() p
  ),
  counted as (select count(*) as n from people)
  select p.email, p.name, p.answer, p.in_tag,
         count(*) over (),
         (select counted.n from counted),
         case when p_tag is null then 0::bigint else (select count(*) from public.client_tag_members m where m.tag_id = p_tag) end
    from people p
   where (pattern is null or lower(p.name) like pattern or p.email like pattern)
     and (p_only is null or p.email = any (p_only))
     and (not coalesce(p_in_tag_only, false) or p.in_tag)
   order by lower(coalesce(nullif(p.name, ''), p.email)), p.email
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- Every email matching a search (up to 5,000, a campaign's or offer's
-- most picked), leaving out those who said no when `p_skip_said_no`:
-- "Choose all" in a picker.
create or replace function public.dashboard_people_emails(p_query text default null, p_skip_said_no boolean default true)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select array_agg(x.email)
      from (
        select p.email
          from public.marketing_people() p
         where (pattern is null or lower(p.name) like pattern or p.email like pattern)
           and (not coalesce(p_skip_said_no, true) or p.answer <> 'no')
         order by lower(coalesce(nullif(p.name, ''), p.email)), p.email
         limit 5000
      ) x
  ), '{}'::text[]);
end;
$$;

-- How many clients each tag holds.
create or replace function public.client_tag_sizes()
returns table (tag_id uuid, members bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query select m.tag_id, count(*) from public.client_tag_members m group by m.tag_id;
end;
$$;

-- How many clients are Loyal now.
create or replace function public.loyal_count()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (select count(*) from public.loyal_email_set());
end;
$$;

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------

-- Who a draft would go to, for the editor: how many in the group, how many
-- get it, how many said yes / weren't asked / said no; the first names who
-- get it, and (for everyone and Loyal) the first who were never asked.
create or replace function public.campaign_audience_summary(
  p_audience text,
  p_tag_id uuid default null,
  p_chosen text[] default '{}',
  p_preview integer default 12,
  p_unasked integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  with grp as (
    select g.email, s.subscribed, coalesce(p.name, '') as name
      from public.campaign_group(p_audience, p_tag_id, p_chosen) as g(email)
      left join public.email_subscribers s on s.email = g.email
      left join public.marketing_people() p on p.email = g.email
  ),
  getting as (
    select * from grp
     where case when p_audience in ('tag', 'chosen') then grp.subscribed is distinct from false else grp.subscribed is true end
  )
  select jsonb_build_object(
    'group', (select count(*) from grp),
    'getting', (select count(*) from getting),
    'yes', (select count(*) from grp where grp.subscribed is true),
    'notAsked', (select count(*) from grp where grp.subscribed is null),
    'saidNo', (select count(*) from grp where grp.subscribed is false),
    'preview', coalesce((
      select jsonb_agg(jsonb_build_object('email', x.email, 'name', x.name))
        from (select getting.email, getting.name from getting order by lower(coalesce(nullif(getting.name, ''), getting.email)) limit greatest(coalesce(p_preview, 12), 0)) x
    ), '[]'::jsonb),
    'unasked', coalesce((
      select jsonb_agg(jsonb_build_object('email', x.email, 'name', x.name))
        from (select grp.email, grp.name from grp where grp.subscribed is null order by lower(coalesce(nullif(grp.name, ''), grp.email)) limit greatest(coalesce(p_unasked, 50), 0)) x
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

-- Everyone a campaign goes to, for the backend as it starts sending (one
-- value, so the API's row limit doesn't cut it short).
create or replace function public.campaign_audience_emails(p_campaign uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(g.email order by g.email), '{}'::text[])
    from public.email_campaigns c
    cross join lateral public.campaign_getting(c.audience, c.tag_id, c.chosen) as g(email)
   where c.id = p_campaign;
$$;

-- A campaign's sends by status (owners, and the backend as it recounts).
create or replace function public.campaign_send_counts(p_campaign uuid)
returns table (queued bigint, sending bigint, sent bigint, failed bigint, skipped bigint, total bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Only the backend (no signed-in person) or an owner; inside this function the role is always its owner's.
  if auth.uid() is not null and not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select count(*) filter (where s.status = 'queued'),
         count(*) filter (where s.status = 'sending'),
         count(*) filter (where s.status = 'sent'),
         count(*) filter (where s.status = 'failed'),
         count(*) filter (where s.status = 'skipped'),
         count(*)
    from public.email_campaign_sends s
   where s.campaign_id = p_campaign;
end;
$$;

-- A page of who a campaign went to, in the order they went: all, or one
-- status ("waiting" = queued or sending), searched by name or email.
create or replace function public.campaign_sends_page(
  p_campaign uuid,
  p_status text default null,
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (campaign_id uuid, email text, status text, error text, sent_at timestamptz, name text, locale text, picked boolean, total bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select s.campaign_id, s.email, s.status, s.error, s.sent_at, s.name, s.locale, s.picked, count(*) over ()
    from public.email_campaign_sends s
   where s.campaign_id = p_campaign
     and (p_status is null or s.status = p_status or (p_status = 'waiting' and s.status in ('queued', 'sending')))
     and (pattern is null or s.email like pattern or lower(coalesce(s.name, '')) like pattern)
   order by s.sent_at asc nulls last, s.email
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- A page of subscribers (said yes or no), most recent change first:
-- everyone, or those who said yes / no, searched by name or email.
create or replace function public.subscribers_page(
  p_query text default null,
  p_answer text default 'all',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (email text, name text, locale text, subscribed boolean, changed_by text, changed_at timestamptz, total bigint, said_yes bigint, said_no bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with answered as (select * from public.email_subscribers s where s.subscribed is not null)
  select s.email, s.name, s.locale, s.subscribed, s.changed_by, s.changed_at,
         count(*) over (),
         (select count(*) from answered a where a.subscribed),
         (select count(*) from answered a where not a.subscribed)
    from answered s
   where (pattern is null or lower(s.email || ' ' || coalesce(s.name, '')) like pattern)
     and (coalesce(p_answer, 'all') = 'all' or (p_answer = 'yes') = s.subscribed)
   order by s.changed_at desc, s.email
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------

-- How each offer did (owners): bookings that used it (held times and
-- requests that didn't go ahead aren't counted), what it took off and what they paid.
create or replace function public.offer_usage()
returns table (offer_id uuid, uses bigint, discount_paise bigint, paid_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select b.offer_id, count(*), coalesce(sum(b.offer_discount_paise), 0)::bigint, coalesce(sum(b.amount_paise), 0)::bigint
    from public.bookings b
   where b.offer_id is not null and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
   group by b.offer_id;
end;
$$;

-- An offer's uses so far, in all and by one email, as `check_offer_limits()`
-- counts them (the backend's quote).
create or replace function public.offer_use_counts(p_ids uuid[], p_email text default null)
returns table (offer_id uuid, total bigint, mine bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select b.offer_id, count(*), count(*) filter (where b.contact_email = lower(btrim(p_email)))
    from public.bookings b
   where b.offer_id = any (p_ids)
     and (b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show') or (b.status = 'held' and b.hold_expires_at > now()))
   group by b.offer_id;
$$;

-- Whether one client is Loyal now (the backend's quote for a Loyal offer).
create or replace function public.client_is_loyal(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.loyal_email_set() l where l = lower(btrim(p_email)));
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on function
  public.dashboard_bookings(text, text, timestamptz, uuid, integer),
  public.dashboard_booking_counts(),
  public.dashboard_clients(text, text, text, text, integer, integer),
  public.dashboard_people(text, text[], uuid, boolean, integer, integer),
  public.dashboard_people_emails(text, boolean),
  public.client_tag_sizes(),
  public.loyal_count(),
  public.campaign_audience_summary(text, uuid, text[], integer, integer),
  public.campaign_audience_emails(uuid),
  public.campaign_send_counts(uuid),
  public.campaign_sends_page(uuid, text, text, integer, integer),
  public.subscribers_page(text, text, integer, integer),
  public.offer_usage(),
  public.offer_use_counts(uuid[], text),
  public.client_is_loyal(text)
from public, anon, authenticated;

-- The dashboard's (each checks the role itself).
grant execute on function
  public.dashboard_bookings(text, text, timestamptz, uuid, integer),
  public.dashboard_booking_counts(),
  public.dashboard_clients(text, text, text, text, integer, integer),
  public.dashboard_people(text, text[], uuid, boolean, integer, integer),
  public.dashboard_people_emails(text, boolean),
  public.client_tag_sizes(),
  public.loyal_count(),
  public.campaign_audience_summary(text, uuid, text[], integer, integer),
  public.campaign_send_counts(uuid),
  public.campaign_sends_page(uuid, text, text, integer, integer),
  public.subscribers_page(text, text, integer, integer),
  public.offer_usage()
to authenticated;

-- The backend's (secret key).
grant execute on function
  public.campaign_audience_emails(uuid),
  public.campaign_send_counts(uuid),
  public.offer_use_counts(uuid[], text),
  public.client_is_loyal(text)
to service_role;
