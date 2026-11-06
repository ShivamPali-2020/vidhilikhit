-- Who each campaign went to, kept (docs/dashboard/SKILL.md → Campaigns)
--
-- email_campaign_sends was cleared the day after a campaign finished (it only
-- counted today's emails). Owners now see who each sent campaign went to and
-- the exact email each client got, so the rows stay, with what made each
-- client's copy theirs: the name it greeted them by, its language, and whether
-- it went to them as picked by hand (not subscribed), which changes its footer.

alter table public.email_campaign_sends
  add column name text check (char_length(name) <= 120),
  add column locale text check (char_length(locale) <= 5),
  add column picked boolean not null default false;

comment on table public.email_campaign_sends is
  'One row per recipient of a campaign (batches, never twice), kept: owners see who it went to and what each got.';
comment on column public.email_campaign_sends.name is
  'The name the email greeted them by ({name}), as their subscription had it when it went.';
comment on column public.email_campaign_sends.picked is
  'Sent because an owner picked them by hand, not because they subscribed.';

-- A client's page lists the campaigns they got.
create index email_campaign_sends_email_idx on public.email_campaign_sends (email);
