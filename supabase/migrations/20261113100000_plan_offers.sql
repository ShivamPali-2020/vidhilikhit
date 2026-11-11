-- Offers can target subscription plans (docs/offers/SKILL.md → Plans).
--
-- `offers.applies_to` gains a fourth value, 'plans': such an offer is for
-- subscription plans, not consultations. A `plans`-scope sale discounts a
-- plan's price on the website's plans band (a display discount — plans are
-- still given by hand until online purchase is live). The other scopes
-- ('all', 'singles', 'combos') never touch plans, and 'plans' never touches
-- consultations (`coversService`/`coversPlan` in src/lib/offers/pricing.ts).
--
-- The constraint was created inline in 20261108090000_combos.sql (already
-- live), so it is replaced here rather than edited there.

alter table public.offers drop constraint if exists offers_applies_to_check;
alter table public.offers add constraint offers_applies_to_check check (applies_to in ('all', 'singles', 'combos', 'plans'));

comment on column public.offers.applies_to is
  'What the offer is for: all consultations, singles only, combos only, or subscription plans (''plans''). Used when `services` is null.';
