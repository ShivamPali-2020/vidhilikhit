-- Loyalty badges (docs/dashboard/SKILL.md → Client types): badges clients
-- earn and see on their account, and that owners target with offers and
-- campaigns later.
--
-- • badge_settings: one row per automatic badge (regular, loyal, premium,
--   long-term). Owners set its name per language, a colour from a fixed set,
--   a threshold (where it applies) and whether it's on. Anyone signed in reads
--   it (the account page shows it), only owners change it.
-- • client_tags gains `shown`/`color`/`label`: a tag the owners choose to show
--   becomes a client-facing badge too (its own name and colour); private tags
--   stay hidden.
-- Earning a badge is worked out from the client's own sessions and plans
-- (pure, `src/lib/clients/badges.ts`); this only holds the settings.

-- One of a fixed set of colours, safe in light and dark (mapped to classes).
create domain public.badge_color as text check (value in ('gold', 'indigo', 'emerald', 'violet', 'rose', 'sky', 'amber'));

create table public.badge_settings (
  kind text primary key check (kind in ('regular', 'loyal', 'premium', 'longterm')),
  enabled boolean not null default true,
  -- { en, hi?, mr? }.
  name jsonb not null check (jsonb_typeof(name) = 'object' and length(trim(coalesce(name ->> 'en', ''))) between 1 and 40),
  color public.badge_color not null,
  -- Sessions for regular/loyal; months with a plan for long-term; null for premium.
  threshold integer check (threshold is null or threshold between 1 and 1000),
  updated_at timestamptz not null default now()
);

comment on table public.badge_settings is
  'Settings for the automatic loyalty badges. Owners change them; anyone signed in reads them (the account page shows the badge).';

insert into public.badge_settings (kind, name, color, threshold) values
  ('regular', '{"en":"Regular"}', 'sky', 3),
  ('loyal', '{"en":"Loyal"}', 'gold', 10),
  ('premium', '{"en":"Premium"}', 'violet', null),
  ('longterm', '{"en":"Long-term"}', 'emerald', 12);

alter table public.badge_settings enable row level security;
revoke all on table public.badge_settings from anon, authenticated;
grant select on table public.badge_settings to anon, authenticated;
grant update on table public.badge_settings to authenticated;

create policy "Anyone reads the badge settings" on public.badge_settings for select to anon, authenticated using (true);
create policy "Owners change the badge settings" on public.badge_settings for update to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

create trigger badge_settings_updated_at
  before update on public.badge_settings
  for each row execute function public.set_updated_at();

-- A tag can be shown as a client badge.
alter table public.client_tags
  add column shown boolean not null default false,
  add column color public.badge_color not null default 'amber',
  -- Its display name per language ({ en, hi?, mr? }); the plain `name` is the dashboard's and is used when empty.
  add column label jsonb check (label is null or jsonb_typeof(label) = 'object');

comment on column public.client_tags.shown is 'Shown to the client as a badge on their account (its `label`/`color`); private tags stay hidden.';

grant update (shown, color, label) on table public.client_tags to authenticated;

-- The shown tags a client has, for their account page (their own; by email).
create or replace function public.my_badge_tags()
returns table (name jsonb, color public.badge_color)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(t.label, jsonb_build_object('en', t.name)), t.color
    from public.client_tag_members m
    join public.client_tags t on t.id = m.tag_id
   where t.shown and m.email = public.my_verified_email();
$$;

revoke execute on function public.my_badge_tags() from public, anon;
grant execute on function public.my_badge_tags() to authenticated;
