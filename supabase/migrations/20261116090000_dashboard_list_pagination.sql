-- Dashboard list pagination for reviews, offers, and email campaigns.
--
-- Converts the remaining three unbounded `readAll()` dashboard lists into
-- server-side paginated RPCs matching `dashboard_subscriptions()` and
-- `dashboard_bookings()`, preserving each table's exact access control:
--   • Reviews: owner + team (`is_admin()`), plus `move_approved_review()` so
--     approved-review reordering stays atomic even across pages.
--   • Offers: owners only (`is_owner()`), returning per-offer usage totals on
--     each row and `offer_usage_for(p_ids)` so callers never load all usage.
--   • Campaigns: owners only (`is_owner()`), paged newest first with status
--     filtering and counts.

-- ---------------------------------------------------------------------------
-- Search helpers & indexes
-- ---------------------------------------------------------------------------

create or replace function public.review_search_text(
  p_name text,
  p_text text,
  p_place text,
  p_email text,
  p_social_handle text,
  p_service_slug text
)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(
    coalesce(p_name, '') || ' ' || coalesce(p_text, '') || ' ' || coalesce(p_place, '') || ' ' ||
    coalesce(p_email, '') || ' ' || coalesce(p_social_handle, '') || ' ' || coalesce(p_service_slug, '')
  );
$$;

-- Expression indexes evaluate under the inserting/updating role (admins write `reviews` directly under RLS).
revoke execute on function public.review_search_text(text, text, text, text, text, text) from public, anon;
grant execute on function public.review_search_text(text, text, text, text, text, text) to authenticated, service_role;

create index reviews_status_created_idx on public.reviews (status, created_at desc, id desc);
create index offers_created_idx on public.offers (created_at desc, id);
create index email_campaigns_created_idx on public.email_campaigns (created_at desc, id);

do $$
declare
  ext text := (select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_trgm');
begin
  if ext is not null then
    execute format(
      'create index reviews_search_idx on public.reviews using gin (public.review_search_text(name, text, place, email, social_handle, service_slug) %I.gin_trgm_ops)',
      ext
    );
    execute format(
      'create index offers_search_idx on public.offers using gin ((lower(name || %L || coalesce(code, %L))) %I.gin_trgm_ops)',
      ' ', '', ext
    );
    execute format(
      'create index email_campaigns_search_idx on public.email_campaigns using gin ((lower(coalesce(subject, %L) || %L || kind)) %I.gin_trgm_ops)',
      '', ' ', ext
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reviews (owners + team)
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_reviews(
  p_tab text default 'pending',
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  name text,
  text text,
  lang text,
  service_slug text,
  place text,
  highlights text[],
  status text,
  source text,
  email text,
  booking_id uuid,
  "position" integer,
  approved_at timestamptz,
  social_network text,
  social_handle text,
  social_public boolean,
  created_at timestamptz,
  updated_at timestamptz,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tab text := case when p_tab in ('pending', 'approved', 'hidden') then p_tab else 'pending' end;
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select r.id, r.name, r.text, r.lang, r.service_slug, r.place, r.highlights, r.status, r.source,
         r.email, r.booking_id, r.position, r.approved_at, r.social_network, r.social_handle,
         r.social_public, r.created_at, r.updated_at, count(*) over ()
    from public.reviews r
   where r.status = tab
     and (pattern is null or public.review_search_text(r.name, r.text, r.place, r.email, r.social_handle, r.service_slug) like pattern)
   order by
     case when tab = 'approved' then r.position end asc nulls last,
     case when tab = 'approved' then r.approved_at end desc nulls last,
     r.created_at desc,
     r.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.dashboard_review_counts()
returns table (pending bigint, approved bigint, hidden bigint)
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
  select count(*) filter (where r.status = 'pending'),
         count(*) filter (where r.status = 'approved'),
         count(*) filter (where r.status = 'hidden')
    from public.reviews r;
end;
$$;

-- Moves one approved review up (-1) or down (+1) in website order, across any
-- page boundary, normalizing sparse positions once if needed and rewriting
-- only rows whose position changed.
create or replace function public.move_approved_review(p_id uuid, p_by integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  ordered uuid[];
  idx integer;
  target integer;
  swap_id uuid;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_by not in (-1, 1) then
    return false;
  end if;

  -- Serialize order writes across approved reviews.
  perform 1 from public.reviews r where r.status = 'approved' for update;

  select array_agg(r.id order by r.position asc nulls last, r.approved_at desc nulls last, r.created_at desc, r.id desc)
    into ordered
    from public.reviews r
   where r.status = 'approved';

  if ordered is null then
    return false;
  end if;

  idx := array_position(ordered, p_id);
  if idx is null then
    return false;
  end if;

  target := idx + p_by;
  if target < 1 or target > array_length(ordered, 1) then
    return false;
  end if;

  swap_id := ordered[target];
  ordered[target] := ordered[idx];
  ordered[idx] := swap_id;

  update public.reviews r
     set "position" = (u.ord - 1)::integer
    from unnest(ordered) with ordinality as u(id, ord)
   where r.id = u.id
     and r.position is distinct from (u.ord - 1)::integer;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Offers (owners only)
-- ---------------------------------------------------------------------------

-- Per-offer usage totals scoped to the given offer IDs.
create or replace function public.offer_usage_for(p_ids uuid[])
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
  select b.offer_id,
         count(*)::bigint,
         coalesce(sum(b.offer_discount_paise), 0)::bigint,
         coalesce(sum(b.amount_paise), 0)::bigint
    from public.bookings b
   where b.offer_id = any (p_ids)
     and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
   group by b.offer_id;
end;
$$;

create or replace function public.dashboard_offers(
  p_tab text default 'live',
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  name text,
  kind text,
  code text,
  discount_type text,
  percent smallint,
  max_discount_paise integer,
  flat_paise integer,
  services text[],
  applies_to text,
  audience text,
  tag_id uuid,
  chosen text[],
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses integer,
  per_client smallint,
  banner boolean,
  paused boolean,
  archived_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  uses bigint,
  discount_paise bigint,
  paid_paise bigint,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tab text := case when p_tab in ('live', 'scheduled', 'ended') then p_tab else 'live' end;
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with used as (
    select b.offer_id,
           count(*)::bigint as uses,
           coalesce(sum(b.offer_discount_paise), 0)::bigint as discount_paise,
           coalesce(sum(b.amount_paise), 0)::bigint as paid_paise
      from public.bookings b
     where b.offer_id is not null
       and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
     group by b.offer_id
  ),
  filtered as (
    select o.*,
           coalesce(u.uses, 0)::bigint as uses,
           coalesce(u.discount_paise, 0)::bigint as discount_paise,
           coalesce(u.paid_paise, 0)::bigint as paid_paise
      from public.offers o
      left join used u on u.offer_id = o.id
     where (pattern is null or lower(o.name || ' ' || coalesce(o.code, '')) like pattern)
       and (
         case
           when o.archived_at is not null
             or (o.ends_at is not null and o.ends_at <= now())
             or (o.max_uses is not null and coalesce(u.uses, 0) >= o.max_uses)
             then 'ended'
           when not o.paused and o.starts_at > now()
             then 'scheduled'
           else 'live'
         end
       ) = tab
  )
  select f.id, f.name, f.kind, f.code, f.discount_type, f.percent, f.max_discount_paise, f.flat_paise,
         f.services, f.applies_to, f.audience, f.tag_id, f.chosen, f.starts_at, f.ends_at,
         f.max_uses, f.per_client, f.banner, f.paused, f.archived_at, f.created_at, f.updated_at,
         f.uses, f.discount_paise, f.paid_paise, count(*) over ()
    from filtered f
   order by f.created_at desc, f.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.dashboard_offer_counts()
returns table (live bigint, scheduled bigint, ended bigint)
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
  with used as (
    select b.offer_id, count(*)::bigint as uses
      from public.bookings b
     where b.offer_id is not null
       and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
     group by b.offer_id
  ),
  states as (
    select case
             when o.archived_at is not null
               or (o.ends_at is not null and o.ends_at <= now())
               or (o.max_uses is not null and coalesce(u.uses, 0) >= o.max_uses)
               then 'ended'
             when not o.paused and o.starts_at > now()
               then 'scheduled'
             else 'live'
           end as tab
      from public.offers o
      left join used u on u.offer_id = o.id
  )
  select count(*) filter (where s.tab = 'live'),
         count(*) filter (where s.tab = 'scheduled'),
         count(*) filter (where s.tab = 'ended')
    from states s;
end;
$$;

-- ---------------------------------------------------------------------------
-- Email campaigns (owners only)
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_campaigns(
  p_status text default 'all',
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  -- The list only needs the header, status, timing and counts; the body and
  -- attachments (which can be large) are loaded by `loadCampaign()` when a
  -- campaign is opened, so they are deliberately left out of every list row.
  id uuid,
  kind text,
  subject text,
  audience text,
  chosen text[],
  tag_id uuid,
  status text,
  send_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  recipients integer,
  sent integer,
  failed integer,
  unsubscribed integer,
  created_at timestamptz,
  updated_at timestamptz,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  status_filter text := coalesce(p_status, 'all');
  pattern text := public.contains_pattern(p_query);
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select c.id, c.kind, c.subject, c.audience, c.chosen, c.tag_id, c.status,
         c.send_at, c.started_at, c.finished_at, c.recipients, c.sent, c.failed,
         c.unsubscribed, c.created_at, c.updated_at, count(*) over ()
    from public.email_campaigns c
   where (
           status_filter = 'all'
           or (status_filter = 'scheduled' and c.status in ('scheduled', 'sending'))
           or c.status = status_filter
         )
     and (pattern is null or lower(coalesce(c.subject, '') || ' ' || c.kind) like pattern)
   order by c.created_at desc, c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.dashboard_campaign_counts()
returns table (total bigint, draft bigint, scheduled bigint, sent bigint, cancelled bigint)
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
  select count(*),
         count(*) filter (where c.status = 'draft'),
         count(*) filter (where c.status in ('scheduled', 'sending')),
         count(*) filter (where c.status = 'sent'),
         count(*) filter (where c.status = 'cancelled')
    from public.email_campaigns c;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on function
  public.dashboard_reviews(text, text, integer, integer),
  public.dashboard_review_counts(),
  public.move_approved_review(uuid, integer),
  public.offer_usage_for(uuid[]),
  public.dashboard_offers(text, text, integer, integer),
  public.dashboard_offer_counts(),
  public.dashboard_campaigns(text, text, integer, integer),
  public.dashboard_campaign_counts()
from public, anon, authenticated;

grant execute on function
  public.dashboard_reviews(text, text, integer, integer),
  public.dashboard_review_counts(),
  public.move_approved_review(uuid, integer),
  public.offer_usage_for(uuid[]),
  public.dashboard_offers(text, text, integer, integer),
  public.dashboard_offer_counts(),
  public.dashboard_campaigns(text, text, integer, integer),
  public.dashboard_campaign_counts()
to authenticated;

