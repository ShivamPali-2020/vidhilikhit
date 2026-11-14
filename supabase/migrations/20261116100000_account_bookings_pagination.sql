-- Server-side pagination and summary for a signed-in client's bookings on
-- `/account/` (`page size = 10` on the UI, never limited by Supabase's 1,000-row cap).

create index bookings_user_starts_idx on public.bookings (user_id, starts_at desc, id desc);

-- Bucket counts, loyalty held-session standing, and up to three summary IDs
-- (soonest upcoming spotlight, latest booking, latest booking with notes) for
-- the signed-in caller (`auth.uid()`).
create or replace function public.my_bookings_summary()
returns table (
  upcoming bigint,
  completed bigint,
  past bigint,
  total bigint,
  held_sessions bigint,
  first_held_at timestamptz,
  spotlight_id uuid,
  latest_id uuid,
  latest_notes_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  return query
  with mine as (
    select b.id,
           b.starts_at,
           b.ends_at,
           b.status,
           (b.ends_at >= now() and b.status in ('held', 'awaiting_approval', 'confirmed')) as is_upcoming,
           (
             b.status in ('confirmed', 'completed')
             and exists (
               select 1
                 from public.session_notes n
                where n.booking_id = b.id
                  and (btrim(n.body) <> '' or jsonb_array_length(n.files) > 0)
             )
           ) as has_notes,
           (b.status = 'completed' or (b.status = 'confirmed' and b.ends_at <= now())) as is_held
      from public.bookings b
     where b.user_id = (select auth.uid())
  ),
  bucketed as (
    select m.*,
           (not m.is_upcoming and (m.status in ('completed', 'confirmed') or m.has_notes)) as is_completed
      from mine m
  )
  select count(*) filter (where b.is_upcoming),
         count(*) filter (where b.is_completed),
         count(*) filter (where not b.is_upcoming and not b.is_completed),
         count(*),
         count(*) filter (where b.is_held),
         min(b.ends_at) filter (where b.is_held),
         (array_agg(b.id order by b.starts_at asc, b.id asc) filter (where b.is_upcoming))[1],
         (array_agg(b.id order by b.starts_at desc, b.id desc))[1],
         (array_agg(b.id order by b.starts_at desc, b.id desc) filter (where b.has_notes))[1]
    from bucketed b;
end;
$$;

-- One page (default 10) of the signed-in caller's bookings, filtered and
-- ordered server-side (soonest first for `upcoming`, newest first elsewhere).
create or replace function public.my_bookings_page(
  p_filter text default 'all',
  p_limit integer default 10,
  p_offset integer default 0,
  p_exclude_id uuid default null
)
returns table (
  id uuid,
  reference text,
  service_slug text,
  starts_at timestamptz,
  ends_at timestamptz,
  status public.booking_status,
  meet_url text,
  confirm_by timestamptz,
  paid_by text,
  plan_label text,
  made_by uuid,
  hold_expires_at timestamptz,
  offer_label text,
  combo jsonb,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  filter_name text := case when p_filter in ('upcoming', 'completed', 'past', 'all') then p_filter else 'all' end;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  return query
  with mine as (
    select b.id, b.reference, b.service_slug, b.starts_at, b.ends_at, b.status,
           b.meet_url, b.confirm_by, b.paid_by, b.plan_label, b.made_by,
           b.hold_expires_at, b.offer_label, b.combo,
           (b.ends_at >= now() and b.status in ('held', 'awaiting_approval', 'confirmed')) as is_upcoming,
           (
             b.status in ('confirmed', 'completed')
             and exists (
               select 1
                 from public.session_notes n
                where n.booking_id = b.id
                  and (btrim(n.body) <> '' or jsonb_array_length(n.files) > 0)
             )
           ) as has_notes
      from public.bookings b
     where b.user_id = (select auth.uid())
       and (p_exclude_id is null or b.id <> p_exclude_id)
  ),
  filtered as (
    select m.*
      from mine m
     where case filter_name
             when 'upcoming' then m.is_upcoming
             when 'completed' then not m.is_upcoming and (m.status in ('completed', 'confirmed') or m.has_notes)
             when 'past' then not m.is_upcoming and not (m.status in ('completed', 'confirmed') or m.has_notes)
             else true
           end
  )
  select f.id, f.reference, f.service_slug, f.starts_at, f.ends_at, f.status,
         f.meet_url, f.confirm_by, f.paid_by, f.plan_label, f.made_by,
         f.hold_expires_at, f.offer_label, f.combo, count(*) over ()
    from filtered f
   order by
     -- 'all' leads with upcoming sessions, then history
     case when filter_name = 'all' and not f.is_upcoming then 1 else 0 end,
     -- upcoming (its own tab, or the upcoming group within 'all') soonest first
     case when f.is_upcoming and filter_name in ('upcoming', 'all') then f.starts_at end asc,
     case when f.is_upcoming and filter_name in ('upcoming', 'all') then f.id end asc,
     -- everyone else newest first
     f.starts_at desc,
     f.id desc
   limit least(greatest(coalesce(p_limit, 10), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke execute on function
  public.my_bookings_summary(),
  public.my_bookings_page(text, integer, integer, uuid)
from public, anon, authenticated;

grant execute on function
  public.my_bookings_summary(),
  public.my_bookings_page(text, integer, integer, uuid)
to authenticated;

