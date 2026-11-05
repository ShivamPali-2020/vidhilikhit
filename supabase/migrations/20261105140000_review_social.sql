-- A reviewer's social media account (docs/catalogs/SKILL.md → Reviews):
-- optional; shown with their review on the website only when they ticked
-- "Show it with my review" (social_public). Siddhesh and the team always see
-- it in the dashboard.
--
-- • reviews.social_network / social_handle / social_public, kept together.
-- • submit_review() takes them (a handle typed as "@asha.p" or pasted as a
--   profile link is cleaned; one that still isn't a handle is left out).
-- • approved_reviews() gives the account only when it may be shown.

alter table public.reviews
  add column social_network text check (social_network in ('instagram', 'facebook', 'youtube', 'x', 'linkedin')),
  add column social_handle text check (social_handle ~ '^[A-Za-z0-9._-]{1,60}$'),
  add column social_public boolean not null default false,
  add constraint reviews_social_together check ((social_network is null) = (social_handle is null) and (social_handle is not null or not social_public));

comment on column public.reviews.social_handle is
  'The reviewer''s account on social_network (optional); shown on the website only when social_public.';

grant insert (social_network, social_handle, social_public) on table public.reviews to authenticated;
grant update (social_network, social_handle, social_public) on table public.reviews to authenticated;

-- A handle from what someone typed: "@asha.p", a pasted profile link, spaces.
create or replace function public.clean_social_handle(p_network text, p_typed text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when handle ~ '^[A-Za-z0-9._-]{1,60}$' then handle end
  from (
    select ltrim(btrim(coalesce(
      case p_network
        when 'instagram' then substring(p_typed from '(?i)instagram\.com/([^/?#]+)')
        when 'facebook' then substring(p_typed from '(?i)facebook\.com/(?:profile\.php\?id=)?([^/?#&]+)')
        when 'youtube' then substring(p_typed from '(?i)youtube\.com/@?([^/?#]+)')
        when 'x' then substring(p_typed from '(?i)(?:x|twitter)\.com/([^/?#]+)')
        when 'linkedin' then substring(p_typed from '(?i)linkedin\.com/in/([^/?#]+)')
      end,
      p_typed, ''
    )), '@') as handle
  ) cleaned;
$$;

revoke execute on function public.clean_social_handle(text, text) from public;
grant execute on function public.clean_social_handle(text, text) to anon, authenticated, service_role;

drop function public.submit_review(text, text, text, text, text, text, text, boolean);

-- A client's review from the website, waiting for approval (as before), now
-- with their social account if they gave one.
create function public.submit_review(
  p_name text,
  p_text text,
  p_lang text,
  p_service text default null,
  p_place text default null,
  p_email text default null,
  p_reference text default null,
  p_consent boolean default false,
  p_social_network text default null,
  p_social_handle text default null,
  p_social_public boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := btrim(coalesce(p_name, ''));
  clean_text text := btrim(coalesce(p_text, ''));
  clean_place text := nullif(btrim(coalesce(p_place, '')), '');
  clean_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  clean_service text := nullif(btrim(coalesce(p_service, '')), '');
  network text := case when p_social_network in ('instagram', 'facebook', 'youtube', 'x', 'linkedin') then p_social_network end;
  handle text := case when network is not null then public.clean_social_handle(network, p_social_handle) end;
  booked_id uuid;
  booked_service text;
begin
  if not coalesce(p_consent, false) then
    raise exception 'consent needed' using errcode = '22023';
  end if;
  if (select count(*) from public.reviews where status = 'pending') >= 300 then
    raise exception 'too many reviews waiting' using errcode = '54000';
  end if;
  if exists (
    select 1 from public.reviews r
    where r.text = clean_text and r.created_at > now() - interval '1 day'
  ) then
    return true;
  end if;

  if nullif(btrim(coalesce(p_reference, '')), '') is not null then
    select b.id, b.service_slug into booked_id, booked_service
    from public.bookings b
    where b.reference = upper(btrim(p_reference))
      and b.status not in ('held', 'expired');
  end if;

  insert into public.reviews (name, text, lang, service_slug, place, email, booking_id, status, source, social_network, social_handle, social_public)
  values (
    clean_name,
    clean_text,
    case when p_lang in ('en', 'hi', 'mr') then p_lang else 'en' end,
    coalesce(clean_service, booked_service),
    clean_place,
    clean_email,
    booked_id,
    'pending',
    'client',
    case when handle is not null then network end,
    handle,
    handle is not null and coalesce(p_social_public, false)
  );
  return true;
end;
$$;

drop function public.approved_reviews();

-- What the website shows: approved reviews in order, without anything
-- private; the social account only when the reviewer agreed to show it.
create function public.approved_reviews()
returns table (id uuid, name text, text text, lang text, service_slug text, place text, highlight text, booked boolean, social_network text, social_handle text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.name, r.text, r.lang, r.service_slug, r.place, r.highlight, r.booking_id is not null,
    case when r.social_public then r.social_network end,
    case when r.social_public then r.social_handle end
  from public.reviews r
  where r.status = 'approved'
  order by r.position nulls last, r.approved_at desc, r.created_at desc;
$$;

revoke execute on function public.submit_review(text, text, text, text, text, text, text, boolean, text, text, boolean), public.approved_reviews() from public;
grant execute on function public.submit_review(text, text, text, text, text, text, text, boolean, text, text, boolean), public.approved_reviews() to anon, authenticated, service_role;
