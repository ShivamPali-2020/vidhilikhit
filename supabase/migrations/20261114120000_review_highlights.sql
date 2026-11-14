-- ---------------------------------------------------------------------------
-- Multiple gold highlights per review
-- ---------------------------------------------------------------------------
-- A review could carry one `highlight` phrase (shown under a gold marker). The
-- team can now pick several. `highlights` is the list (each copied exactly from
-- the text; the app validates that). The old single `highlight` column stays
-- for safety but is no longer written. `approved_reviews()` now gives the list.
-- (docs/sections/reviews/SKILL.md, docs/catalogs/SKILL.md → Reviews.)
-- ---------------------------------------------------------------------------

alter table public.reviews
  add column highlights text[] not null default '{}'
    check (coalesce(array_length(highlights, 1), 0) <= 6);

-- Carry the single highlight each review already has into the new list.
update public.reviews set highlights = array[highlight] where highlight is not null and btrim(highlight) <> '';

grant insert (highlights) on table public.reviews to authenticated;
grant update (highlights) on table public.reviews to authenticated;

-- What the website shows: approved reviews in order, now with the highlight list.
drop function public.approved_reviews();
create function public.approved_reviews()
returns table (id uuid, name text, text text, lang text, service_slug text, place text, highlights text[], booked boolean, social_network text, social_handle text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.name, r.text, r.lang, r.service_slug, r.place, r.highlights, r.booking_id is not null,
    case when r.social_public then r.social_network end,
    case when r.social_public then r.social_handle end
  from public.reviews r
  where r.status = 'approved'
  order by r.position nulls last, r.approved_at desc, r.created_at desc;
$$;

revoke execute on function public.approved_reviews() from public;
grant execute on function public.approved_reviews() to anon, authenticated, service_role;
