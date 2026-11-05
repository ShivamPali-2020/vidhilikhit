-- Client types (docs/dashboard/SKILL.md → Client types): Loyal and the
-- owners' own tags, for finding clients and for campaigns.
--
-- • Loyal is worked out from the bookings (10 sessions held: completed, or
--   confirmed and over; paid or free), unless an owner set it:
--   `client_loyalty` keeps only owners' choices (loyal yes or no, by email).
-- • client_tags: tags owners make ("VIP", "Marriage"…); client_tag_members:
--   who is in each, by email (clients are their bookings' email).
-- • A campaign can go to the Loyal clients or to a tag, worked out when it
--   sends (still only to those subscribed).
-- Team members can see all of it; only owners change it.

-- ---------------------------------------------------------------------------
-- Loyal, as set by an owner
-- ---------------------------------------------------------------------------

create table public.client_loyalty (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  -- true: Loyal whatever the count; false: not Loyal even at 10 sessions.
  loyal boolean not null,
  set_at timestamptz not null default now(),
  set_by uuid default auth.uid() references auth.users (id) on delete set null
);

comment on table public.client_loyalty is
  'Owners'' choices about Loyal (otherwise 10 sessions held make a client Loyal). Changed through set_loyalty().';

alter table public.client_loyalty enable row level security;
revoke all on table public.client_loyalty from anon, authenticated;
grant select on table public.client_loyalty to authenticated;

create policy "The team sees who is Loyal by choice" on public.client_loyalty for select to authenticated using ((select public.is_admin()));

-- An owner marks a client Loyal (true), not Loyal (false), or back to the count (null).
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
  else
    insert into public.client_loyalty (email, loyal, set_by)
    values (v_email, p_loyal, (select auth.uid()))
    on conflict (email) do update set loyal = excluded.loyal, set_at = now(), set_by = excluded.set_by;
  end if;
  return p_loyal;
end;
$$;

revoke all on function public.set_loyalty(text, boolean) from public, anon;
grant execute on function public.set_loyalty(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Owners' tags
-- ---------------------------------------------------------------------------

create table public.client_tags (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40 and name = btrim(name)),
  created_at timestamptz not null default now()
);

create unique index client_tags_name_idx on public.client_tags (lower(name));

comment on table public.client_tags is 'Tags owners put clients in ("VIP", "Marriage"…), for finding them and for campaigns.';

alter table public.client_tags enable row level security;
revoke all on table public.client_tags from anon, authenticated;
grant select, delete on table public.client_tags to authenticated;
grant insert (name) on table public.client_tags to authenticated;
grant update (name) on table public.client_tags to authenticated;

create policy "The team sees the tags" on public.client_tags for select to authenticated using ((select public.is_admin()));
create policy "Owners make tags" on public.client_tags for insert to authenticated with check ((select public.is_owner()));
create policy "Owners rename tags" on public.client_tags for update to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));
create policy "Owners remove tags" on public.client_tags for delete to authenticated using ((select public.is_owner()));

create table public.client_tag_members (
  tag_id uuid not null references public.client_tags (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  added_at timestamptz not null default now(),
  primary key (tag_id, email)
);

create index client_tag_members_email_idx on public.client_tag_members (email);

alter table public.client_tag_members enable row level security;
revoke all on table public.client_tag_members from anon, authenticated;
grant select, delete on table public.client_tag_members to authenticated;
grant insert (tag_id, email) on table public.client_tag_members to authenticated;

create policy "The team sees who has which tag" on public.client_tag_members for select to authenticated using ((select public.is_admin()));
create policy "Owners tag clients" on public.client_tag_members for insert to authenticated with check ((select public.is_owner()));
create policy "Owners untag clients" on public.client_tag_members for delete to authenticated using ((select public.is_owner()));

-- ---------------------------------------------------------------------------
-- Campaigns to the Loyal clients or to a tag
-- ---------------------------------------------------------------------------

alter table public.email_campaigns
  drop constraint email_campaigns_audience_check,
  add constraint email_campaigns_audience_check check (audience in ('all', 'chosen', 'loyal', 'tag')),
  -- The tag a campaign goes to (audience 'tag'); a deleted tag leaves nobody.
  add column tag_id uuid references public.client_tags (id) on delete set null;

grant insert (tag_id) on table public.email_campaigns to authenticated;
grant update (tag_id) on table public.email_campaigns to authenticated;
