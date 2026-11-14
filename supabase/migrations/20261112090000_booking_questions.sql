-- A single consultation's extra questions (docs/catalogs/SKILL.md → Extra questions)
--
-- Siddhesh can add his own questions to a single consultation, after its
-- built-in form (birth details, two people, a property or a question),
-- with the same form builder as a combo's. The questions live with the
-- consultations (the `services` content document); a booking keeps them as
-- they were when booked, so editing them later never garbles its answers:
-- * bookings.questions: the extra questions as they were (a form list, like
--   bookings.combo's `form`). The answers are in `details.answers`, by
--   field id. Not money: the team and the booking's client read it like the
--   booking's other details.

alter table public.bookings
  add column questions jsonb check (
    questions is null
    or (jsonb_typeof(questions) = 'array' and pg_column_size(questions) <= 20000)
  );

comment on column public.bookings.questions is
  'A single consultation''s extra questions as they were when booked (a form list). The answers are in details.answers, by field id.';

grant select (questions) on table public.bookings to authenticated;
