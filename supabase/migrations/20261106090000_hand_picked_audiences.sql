-- Campaigns to clients an owner picked by hand (docs/dashboard/SKILL.md →
-- Campaigns): "Chosen clients" and a tag go to everyone in them who hasn't
-- unsubscribed, whether or not they ever said yes. "Everyone subscribed" and
-- "Loyal clients" still go only to those who said yes.
--
-- • email_subscribers.subscribed may now be null: never said yes or no. The
--   backend adds such a row when a hand-picked campaign first emails someone,
--   so their email has a working unsubscribe link (the row's token). The
--   dashboard treats it like no row at all.

alter table public.email_subscribers alter column subscribed drop not null;

comment on column public.email_subscribers.subscribed is
  'true: said yes; false: said no (never emailed again); null: never asked, emailed only because an owner chose them by hand.';

comment on column public.email_campaigns.chosen is
  'The clients an owner chose (audience ''chosen''): all of them get it except those who unsubscribed.';
