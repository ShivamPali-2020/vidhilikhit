-- A lighter dashboard (2026-11-05): page words and the Rashifal live in the
-- code now, so the dashboard keeps only what runs the business.
--
-- Removed (take a backup first: `supabase db dump`, docs/supabase/SKILL.md):
-- - Siddhesh's own Rashifal readings (`rashifal_overrides`); the website's
--   calculated Rashifal stays.
-- - Page words and Rashifal sentences saved from the dashboard
--   (`page:<page>:<lang>`, `rashifal:<lang>` in the content store).
--
-- Kept in the content store: business details (`site`), consultations
-- (`services`, `services:<lang>`), which pages show (`pages`) and each page's
-- sections (`layout:<page>`). Nothing about bookings, clients, payments,
-- reviews or the team changes.

drop table if exists public.rashifal_overrides;

delete from public.site_content where key like 'page:%' or key like 'rashifal:%';

-- Only the documents the dashboard still saves.
alter table public.site_content
  add constraint site_content_known_keys
  check (key in ('site', 'services', 'pages') or key ~ '^(services|layout):[a-z0-9-]+$');
