-- Phase 5 - Rashifal written by Siddhesh: for any rashi and period, his own
-- words replace the generated reading's paragraphs (the meters and lucky
-- colour and number stay). Readings are public, so anyone may read these;
-- only admins write them. The website reads them when it builds, and the
-- pages fetch them again in the browser so a new one shows at once.
-- The generated readings' words are edited separately, as the content store
-- documents `rashifal:<lang>`. See docs/astro-engine/SKILL.md.

create table public.rashifal_overrides (
  id uuid primary key default gen_random_uuid(),
  -- daily: a day ("today" and "tomorrow" readings); weekly: Monday to Sunday; monthly: a calendar month.
  period text not null check (period in ('daily', 'weekly', 'monthly')),
  -- "2026-11-01" (day), the week's Monday, or "2026-11" (month), as the readings are keyed.
  period_key text not null check (
    (period in ('daily', 'weekly') and period_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    or (period = 'monthly' and period_key ~ '^[0-9]{4}-[0-9]{2}$')
  ),
  -- 0 = Mesh … 11 = Meen.
  rashi smallint not null check (rashi between 0 and 11),
  lang text not null check (lang in ('en', 'hi', 'mr')),
  -- Paragraphs separated by a blank line.
  text text not null check (char_length(btrim(text)) between 20 and 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (period, period_key, rashi, lang)
);

-- A week starts on Monday (checked once the key looks like a date).
alter table public.rashifal_overrides
  add constraint rashifal_overrides_week_starts_monday
  check (period <> 'weekly' or extract(isodow from to_date(period_key, 'YYYY-MM-DD')) = 1);

comment on table public.rashifal_overrides is 'Siddhesh''s own Rashifal for a rashi and period, shown instead of the generated paragraphs.';

create trigger rashifal_overrides_stamp_editor
  before insert or update on public.rashifal_overrides
  for each row execute function public.stamp_editor();

alter table public.rashifal_overrides enable row level security;
revoke all on table public.rashifal_overrides from anon, authenticated;
grant select (id, period, period_key, rashi, lang, text, updated_at) on table public.rashifal_overrides to anon, authenticated;
grant select (created_at, updated_by) on table public.rashifal_overrides to authenticated;
grant insert (period, period_key, rashi, lang, text), delete on table public.rashifal_overrides to authenticated;
grant update (text) on table public.rashifal_overrides to authenticated;

create policy "Anyone reads Siddhesh's Rashifal" on public.rashifal_overrides for select to anon, authenticated using (true);
create policy "Admins write Rashifal" on public.rashifal_overrides for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change Rashifal" on public.rashifal_overrides for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins remove Rashifal" on public.rashifal_overrides for delete to authenticated using ((select public.is_admin()));
