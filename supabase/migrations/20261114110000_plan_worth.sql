-- ---------------------------------------------------------------------------
-- Plan Worth override
-- ---------------------------------------------------------------------------
-- A plan's Worth (the crossed-out price above its price on the website) is
-- worked out from its credits at today's consultation prices. Siddhesh can now
-- type a Worth of his own instead: `worth_paise`. NULL keeps the suggested one
-- (today's prices); a number overrides it. Display only - it never changes what
-- a client pays (docs/subscriptions/SKILL.md).
-- ---------------------------------------------------------------------------

alter table public.subscription_plans
  add column worth_paise integer check (worth_paise is null or worth_paise between 0 and 100000000);
