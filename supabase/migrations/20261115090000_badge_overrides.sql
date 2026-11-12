-- Per-client overrides for the four built-in loyalty badges (regular, loyal,
-- premium, longterm), so owners can manually assign or unassign any badge per
-- client regardless of session/plan rules (`docs/dashboard/SKILL.md` → Client types).
--
-- • `client_badge_overrides`: owners grant (`true`) or revoke (`false`) any of
--   the four automatic badges by email. No row = follow the automatic rule.
-- • Kept in sync with `client_loyalty` for `kind = 'loyal'` so existing Loyal
--   audiences, filters and lists see the exact same choice.

create table public.client_badge_overrides (
  email text not null check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  kind text not null check (kind in ('regular', 'loyal', 'premium', 'longterm')),
  granted boolean not null,
  set_at timestamptz not null default now(),
  set_by uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (email, kind)
);

comment on table public.client_badge_overrides is
  'Owners'' manual badge grants/removals per client for regular, loyal, premium and longterm. Changed through set_client_badge().';

insert into public.client_badge_overrides (email, kind, granted, set_at, set_by)
select email, 'loyal', loyal, set_at, set_by
  from public.client_loyalty
on conflict do nothing;

alter table public.client_badge_overrides enable row level security;
revoke all on table public.client_badge_overrides from anon, authenticated;
grant select on table public.client_badge_overrides to authenticated;

create policy "The team sees badge overrides"
  on public.client_badge_overrides for select to authenticated
  using ((select public.is_admin()));

-- Owners grant (true), revoke (false), or reset back to the automatic rule (null).
create or replace function public.set_client_badge(p_email text, p_kind text, p_granted boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  if not public.is_owner() then
    raise exception 'Only an owner can assign or unassign client badges' using errcode = '42501';
  end if;
  if p_kind not in ('regular', 'loyal', 'premium', 'longterm') then
    raise exception 'Unknown badge kind: %', p_kind using errcode = '22023';
  end if;

  if p_granted is null then
    delete from public.client_badge_overrides where email = v_email and kind = p_kind;
  else
    insert into public.client_badge_overrides (email, kind, granted, set_by)
    values (v_email, p_kind, p_granted, (select auth.uid()))
    on conflict (email, kind) do update set granted = excluded.granted, set_at = now(), set_by = excluded.set_by;
  end if;

  -- Keep client_loyalty in sync when changing Loyal.
  if p_kind = 'loyal' then
    if p_granted is null then
      delete from public.client_loyalty where email = v_email;
    else
      insert into public.client_loyalty (email, loyal, set_by)
      values (v_email, p_granted, (select auth.uid()))
      on conflict (email) do update set loyal = excluded.loyal, set_at = now(), set_by = excluded.set_by;
    end if;
  end if;

  return p_granted;
end;
$$;

revoke all on function public.set_client_badge(text, text, boolean) from public, anon;
grant execute on function public.set_client_badge(text, text, boolean) to authenticated;

-- Keep set_loyalty() syncing back into client_badge_overrides too.
create or replace function public.set_loyalty(p_email text, p_loyal boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  if not public.is_owner() then
    raise exception 'Only an owner can change who is Loyal' using errcode = '42501';
  end if;
  if p_loyal is null then
    delete from public.client_loyalty where email = v_email;
    delete from public.client_badge_overrides where email = v_email and kind = 'loyal';
  else
    insert into public.client_loyalty (email, loyal, set_by)
    values (v_email, p_loyal, (select auth.uid()))
    on conflict (email) do update set loyal = excluded.loyal, set_at = now(), set_by = excluded.set_by;
    insert into public.client_badge_overrides (email, kind, granted, set_by)
    values (v_email, 'loyal', p_loyal, (select auth.uid()))
    on conflict (email, kind) do update set granted = excluded.granted, set_at = now(), set_by = excluded.set_by;
  end if;
  return p_loyal;
end;
$$;

revoke all on function public.set_loyalty(text, boolean) from public, anon;
grant execute on function public.set_loyalty(text, boolean) to authenticated;

-- The signed-in client's own manual overrides (for their account page).
create or replace function public.my_badge_overrides()
returns table (kind text, granted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select o.kind, o.granted
    from public.client_badge_overrides o
   where o.email = public.my_verified_email();
$$;

revoke execute on function public.my_badge_overrides() from public, anon;
grant execute on function public.my_badge_overrides() to authenticated;

