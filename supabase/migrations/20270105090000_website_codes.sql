-- Website codes get 6 characters (docs/dashboard/insights-tracking.md → The
-- WhatsApp ref). A code was the first 20 bits of the visitor's ID ("VL-7K2Q",
-- about a million codes): with 90 days of visitors kept, two could share one
-- and a WhatsApp booking be linked to the wrong visits. Now it's the first 30
-- bits ("VL-7K2QM8", about a billion), made by `refOf()` in
-- src/lib/insights/journey.ts and `website_code()` here (a test keeps them
-- equal). The first 4 characters are the old code, so a code already sent in
-- a WhatsApp message still finds its visitor: `visit_by_ref()` matches a
-- 4-character code as the start of a 6-character one. Visits kept now get
-- their 6-character code; `ref` accepts both (a visit recorded by the old
-- `api` function between this migration and its deploy keeps 4).
--
-- 20261220090000_insights_tracking.sql is applied, so it isn't edited.

-- A visitor's website code: "VL-" and the first 30 bits of their ID in Crockford's base 32.
create or replace function public.website_code(p_visitor uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'VL-' || string_agg(
           substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ',
                  ((((('x' || substr(replace(p_visitor::text, '-', ''), 1, 8))::bit(32)::bigint) >> 2) >> (25 - 5 * i)) & 31)::integer + 1,
                  1),
           '' order by i)
    from generate_series(0, 5) as i;
$$;

alter table public.site_visits drop constraint site_visits_ref_check;

update public.site_visits set ref = public.website_code(visitor) where char_length(ref) <> 9;

alter table public.site_visits
  add constraint site_visits_ref_check check (ref ~ '^VL-([0-9A-HJKMNP-TV-Z]{6}|[0-9A-HJKMNP-TV-Z]{4})$');

comment on column public.site_visits.ref is
  'The visitor''s website code ("VL-7K2QM8", website_code()), added to WhatsApp booking messages. 4 characters before 2026-12-18 (the start of today''s code).';

-- As before (20261220090000_insights_tracking.sql), and an older 4-character
-- code finds the visit whose 6-character code starts with it.
create or replace function public.visit_by_ref(p_ref text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with wanted as (select upper(btrim(coalesce(p_ref, ''))) as code)
  select jsonb_build_object(
           'visit', v.id,
           'visitor', v.visitor,
           'ref', v.ref,
           'at', v.last_at,
           'source', v.source,
           'campaign', v.campaign,
           'landing', v.landing,
           'device', v.device,
           'city', v.city,
           'whatsapp', (v.steps & 512) <> 0,
           'visits', (select count(*) from public.site_visits w where w.visitor = v.visitor),
           'firstAt', (select min(w.started_at) from public.site_visits w where w.visitor = v.visitor)
         )
    from public.site_visits v, wanted
   where v.ref = wanted.code
      or (char_length(wanted.code) = 7 and left(v.ref, 7) = wanted.code)
   order by ((v.steps & 512) <> 0) desc, v.last_at desc
   limit 1;
$$;

-- As before, for a 6-character code or an older 4-character one.
create or replace function public.website_ref(p_ref text)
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
  if p_ref is null or upper(btrim(p_ref)) !~ '^VL-([0-9A-HJKMNP-TV-Z]{6}|[0-9A-HJKMNP-TV-Z]{4})$' then
    return null;
  end if;
  return public.visit_by_ref(p_ref);
end;
$$;

revoke execute on function public.website_code(uuid) from public, anon, authenticated;
revoke execute on function public.visit_by_ref(text) from public, anon, authenticated;
revoke execute on function public.website_ref(text) from public, anon;
grant execute on function public.website_ref(text) to authenticated;
