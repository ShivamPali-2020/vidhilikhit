-- Phase 5 - client reviews, managed in the dashboard.
--
-- • Clients write one on the website's review page (`submit_review()`, open to
--   anyone): it waits as `pending` until Siddhesh or his team approves it.
--   A booking reference that matches links it to that booking (shown as a
--   booked client). The client must agree to their words being shown.
-- • The team approves, hides, orders, highlights a phrase, fixes a typo, or
--   adds a review a client sent another way (with their permission).
-- • The build reads the approved ones through `approved_reviews()` (public, like
--   the site); they show on the website after the next publish.
-- Reviews are never invented: see docs/catalogs/SKILL.md.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  -- As the client wants to be named ("Asha P.").
  name text not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  -- In the client's own words.
  text text not null check (char_length(text) between 10 and 1500 and text = btrim(text)),
  lang text not null default 'en' check (lang in ('en', 'hi', 'mr')),
  service_slug text check (service_slug is null or (service_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(service_slug) <= 80)),
  place text check (place is null or (char_length(place) between 1 and 60 and place = btrim(place))),
  -- A phrase copied exactly from the text, shown with a gold highlighter.
  highlight text check (highlight is null or (char_length(highlight) between 2 and 200 and position(highlight in text) > 0)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  -- client: sent through the review page; added: typed in by the team with the client's permission; imported: from the old site.
  source text not null default 'client' check (source in ('client', 'added', 'imported')),
  -- Private: how to reach the client about their review. Never shown.
  email text check (email is null or (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254)),
  -- The booking the client named by its reference, if it matched.
  booking_id uuid references public.bookings (id) on delete set null,
  -- Order on the website (smaller first); unordered approved ones follow, newest first.
  position integer check (position is null or position between 0 and 100000),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.reviews is 'Client reviews: pending until approved in the dashboard; approved ones show on the site after a publish.';

create index reviews_status_idx on public.reviews (status, position, approved_at desc);

create trigger reviews_stamp_editor
  before insert or update on public.reviews
  for each row execute function public.stamp_editor();

-- Notes when a review first goes on the site.
create or replace function public.set_review_approved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'approved' and new.approved_at is null then
    new.approved_at := now();
  end if;
  return new;
end;
$$;

create trigger reviews_set_approved_at
  before insert or update of status on public.reviews
  for each row execute function public.set_review_approved_at();

revoke execute on function public.set_review_approved_at() from public, anon, authenticated;

alter table public.reviews enable row level security;
revoke all on table public.reviews from anon, authenticated;
grant select, delete on table public.reviews to authenticated;
grant insert (name, text, lang, service_slug, place, highlight, status, source, position) on table public.reviews to authenticated;
grant update (name, text, lang, service_slug, place, highlight, status, position) on table public.reviews to authenticated;

create policy "Admins see every review"
  on public.reviews for select to authenticated
  using ((select public.is_admin()));

create policy "Admins add reviews clients sent another way"
  on public.reviews for insert to authenticated
  with check ((select public.is_admin()) and source in ('added', 'imported'));

create policy "Admins approve, hide and tidy reviews"
  on public.reviews for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins delete reviews"
  on public.reviews for delete to authenticated
  using ((select public.is_admin()));

-- A client's review from the website, waiting for approval. Anyone may call
-- it; it checks everything itself, needs the client's consent, ignores the
-- same words sent twice in a day, and stops taking new ones while 300 wait
-- (so a flood can't bury real reviews).
create or replace function public.submit_review(
  p_name text,
  p_text text,
  p_lang text,
  p_service text default null,
  p_place text default null,
  p_email text default null,
  p_reference text default null,
  p_consent boolean default false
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

  insert into public.reviews (name, text, lang, service_slug, place, email, booking_id, status, source)
  values (
    clean_name,
    clean_text,
    case when p_lang in ('en', 'hi', 'mr') then p_lang else 'en' end,
    coalesce(clean_service, booked_service),
    clean_place,
    clean_email,
    booked_id,
    'pending',
    'client'
  );
  return true;
end;
$$;

-- What the website shows: approved reviews in order, without anything private.
create or replace function public.approved_reviews()
returns table (id uuid, name text, text text, lang text, service_slug text, place text, highlight text, booked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.name, r.text, r.lang, r.service_slug, r.place, r.highlight, r.booking_id is not null
  from public.reviews r
  where r.status = 'approved'
  order by r.position nulls last, r.approved_at desc, r.created_at desc;
$$;

revoke execute on function public.submit_review(text, text, text, text, text, text, text, boolean), public.approved_reviews() from public;
grant execute on function public.submit_review(text, text, text, text, text, text, text, boolean), public.approved_reviews() to anon, authenticated, service_role;
