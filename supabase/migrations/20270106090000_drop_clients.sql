-- Clients in profiles, phase 2: the retired `clients` table goes
-- (docs/supabase/SKILL.md → Profiles and the team's clients).
--
-- 20261224090000_clients_in_profiles.sql moved clients into their profiles;
-- the rows it couldn't move (no account yet) were given accounts by the
-- backend's sweep (`moveSaved()`), which emptied the table. Nothing reads it
-- since: the list, the pickers and Insights read profiles.
--
-- A client still waiting here would be lost, so the table is dropped only when
-- it's empty; otherwise this stops (and the release with it) to let the sweep
-- finish first. Its trigger and policy go with it; `set_updated_at()` stays
-- (other tables use it).

do $$
declare
  waiting bigint;
begin
  if to_regclass('public.clients') is null then
    return;
  end if;
  execute 'select count(*) from public.clients' into waiting;
  if waiting > 0 then
    raise exception 'public.clients still has % saved client(s) without an account; let the sweep move them, then release again', waiting;
  end if;
end $$;

drop table if exists public.clients;
