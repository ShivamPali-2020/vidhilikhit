-- The Bookings page by page number (docs/supabase/SKILL.md → Lists at scale).
-- `dashboard_bookings()` paged by the last row seen ("Load more"); the page
-- now shows numbered pages with a page size, so it takes an offset and gives
-- `total` on each row. Its arguments and columns change, so it's dropped and
-- made again.

drop function if exists public.dashboard_bookings(text, text, timestamptz, uuid, integer);

-- One page of bookings, as the team may see them (amounts and payments come
-- from `booking_amounts()` and `payments`, for owners). Tabs as the page
-- shows them: requests (by deadline), upcoming (soonest first), past and
-- cancelled (latest first); a search looks through all of them (latest
-- first). `total` is how many there are, for the page numbers.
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
            b.hold_expires_at, b.offer_id, b.offer_label, b.gateway_offer, count(*) over ()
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

-- The dashboard's (it checks the role itself).
grant execute on function public.dashboard_bookings(text, text, integer, integer) to authenticated;
