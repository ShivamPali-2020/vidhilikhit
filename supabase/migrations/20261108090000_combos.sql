-- Combos (docs/catalogs/SKILL.md → Combos)
--
-- A combo is a consultation Siddhesh sets up in the dashboard: several
-- consultations in one sitting, with its own price, length and form. The
-- combo itself lives with the consultations (the `services` content
-- document); a booking keeps what it needs to stay readable later:
-- * bookings.combo: how many consultations it covered, and the form as it
--   was when booked (the answers are in `details.answers`, by field id), so
--   editing the form later never garbles old bookings. Not money: the team
--   and the booking's client read it like the booking's other details.
-- * offers.applies_to: an offer for all consultations can leave combos out,
--   or be for combos only (used when no consultations are picked).

alter table public.bookings
  add column combo jsonb check (
    combo is null
    or (jsonb_typeof(combo) = 'object' and coalesce(jsonb_typeof(combo -> 'form'), '') = 'array' and pg_column_size(combo) <= 20000)
  );

comment on column public.bookings.combo is
  'A combo booking: { consultations, form } as it was when booked. The answers are in details.answers, by field id.';

grant select (combo) on table public.bookings to authenticated;

alter table public.offers
  add column applies_to text not null default 'all' check (applies_to in ('all', 'singles', 'combos'));

comment on column public.offers.applies_to is
  'With no consultations picked (services is null): all of them, single consultations only, or combos only.';

grant insert (applies_to) on table public.offers to authenticated;
grant update (applies_to) on table public.offers to authenticated;
