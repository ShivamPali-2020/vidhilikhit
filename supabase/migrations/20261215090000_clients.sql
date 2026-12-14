-- Clients Siddhesh adds by hand (docs/dashboard/SKILL.md → Add client).
--
-- * clients: a person the team knows of, by email (the key everything else
--   uses: bookings, plans, notes, tags). Name required; WhatsApp number,
--   language, gender and birth details optional. Written only by the backend
--   (secret key: adding emails the client a welcome when asked); the team
--   reads them.
-- * dashboard_clients(): the Clients list is now everyone who booked, everyone
--   added, and anyone given a plan, so someone with no bookings shows too.
-- * marketing_people(): those added or with a plan can be picked (tags,
--   hand-picked campaigns), like those who booked.
-- * The account: once a client's email is proven (the same moment guest
--   bookings join it), the empty fields of their profile are filled from
--   what the team entered - once, never over what they set themselves.

create table public.clients (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  phone text not null default '' check (char_length(phone) <= 20 and phone ~ '^[0-9+() -]*$'),
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr')),
  gender text check (gender in ('male', 'female')),
  -- { name, date, time, place }, as a profile keeps them.
  birth_details jsonb check (
    birth_details is null
    or (jsonb_typeof(birth_details) = 'object' and octet_length(birth_details::text) <= 2000)
  ),
  added_by uuid references auth.users (id) on delete set null,
  -- Who added them, as the team knows them (their name, else email), kept if they leave the team.
  added_by_name text check (added_by_name is null or char_length(added_by_name) <= 254),
  -- When their account's profile was filled from this (once).
  filled_profile_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.clients is 'Clients the team added (or saved while booking for them or giving them a plan). Admins read; the backend writes.';

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

alter table public.clients enable row level security;

create policy "Admins read clients"
  on public.clients for select
  to authenticated
  using (public.is_admin());

revoke all on public.clients from anon, authenticated;
grant select on public.clients to authenticated;

-- ---------------------------------------------------------------------------
-- The Clients list: booked, added, or holding a plan
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_clients(
  p_query text default null,
  p_sort text default 'recent',
  p_answer text default 'all',
  p_type text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  email text,
  name text,
  phone text,
  locale text,
  bookings integer,
  sessions integer,
  upcoming timestamptz,
  last_session timestamptz,
  first_booked timestamptz,
  paid_paise bigint,
  services text[],
  answer text,
  loyal boolean,
  loyal_by_owner boolean,
  tag_ids uuid[],
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  pattern text := public.contains_pattern(p_query);
  digits text := public.digits_pattern(p_query);
  tag uuid := case when p_type ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_type::uuid end;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with found as (
    select distinct b.contact_email as email
      from public.bookings b
     where pattern is not null
       and (public.booking_search_text(b.contact_name, b.contact_email, b.contact_phone, b.reference, b.offer_label, b.gateway_offer, b.gateway_offer_details ->> 'code') like pattern
            or (digits is not null and public.booking_search_text(b.contact_name, b.contact_email, b.contact_phone, b.reference, b.offer_label, b.gateway_offer, b.gateway_offer_details ->> 'code') like digits))
    union
    select c.email
      from public.clients c
     where pattern is not null
       and (public.booking_search_text(c.name, c.email, c.phone, null, null, null, null) like pattern
            or (digits is not null and public.booking_search_text(c.name, c.email, c.phone, null, null, null, null) like digits))
    union
    select s.email
      from public.client_subscriptions s
     where pattern is not null
       and public.booking_search_text(s.contact_name, s.email, null, null, null, null, null) like pattern
  ),
  booked as (
    select b.contact_email as email,
           (array_agg(b.contact_name order by b.created_at desc))[1] as name,
           (array_agg(b.contact_phone order by b.created_at desc))[1] as phone,
           (array_agg(b.locale order by b.created_at desc))[1] as locale,
           count(*)::integer as bookings,
           (count(*) filter (where b.status = 'completed' or (b.status = 'confirmed' and b.ends_at <= now())))::integer as sessions,
           min(b.starts_at) filter (where b.status = 'confirmed' and b.starts_at > now()) as upcoming,
           max(b.starts_at) filter (where b.status = 'completed' or (b.status = 'confirmed' and b.ends_at <= now())) as last_session,
           min(b.created_at) as first_booked,
           sum(
             case when p.status in ('captured', 'refunded') then greatest(0, b.amount_paise - p.refunded_paise) else 0 end
             + case when b.paid_by = 'outside' and b.status in ('confirmed', 'completed', 'no_show') then b.amount_paise else 0 end
           )::bigint as paid,
           array_agg(b.service_slug order by b.created_at desc) as services
      from public.bookings b
      left join public.payments p on p.booking_id = b.id
     where b.status not in ('held', 'expired')
       and (pattern is null or b.contact_email in (select found.email from found))
     group by b.contact_email
  ),
  people as (
    select booked.email from booked
    union
    select c.email from public.clients c where pattern is null or c.email in (select found.email from found)
    union
    select s.email from public.client_subscriptions s where pattern is null or s.email in (select found.email from found)
  ),
  summed as (
    select p.email,
           coalesce(bk.name, c.name, nullif(sub.contact_name, ''), split_part(p.email, '@', 1)) as name,
           coalesce(bk.phone, c.phone, '') as phone,
           coalesce(bk.locale, c.locale, sub.locale, 'en') as locale,
           coalesce(bk.bookings, 0) as bookings,
           coalesce(bk.sessions, 0) as sessions,
           bk.upcoming,
           bk.last_session,
           coalesce(bk.first_booked, c.created_at, sub.created_at) as first_booked,
           coalesce(bk.paid, 0)::bigint as paid,
           coalesce(bk.services, '{}'::text[]) as services
      from people p
      left join booked bk on bk.email = p.email
      left join public.clients c on c.email = p.email
      left join lateral (
        select s.contact_name, s.locale, s.created_at
          from public.client_subscriptions s
         where s.email = p.email
         order by s.created_at
         limit 1
      ) sub on true
  ),
  typed as (
    select s.*,
           sub.subscribed,
           coalesce(l.loyal, s.sessions >= 10) as is_loyal,
           l.loyal is not null as by_owner,
           coalesce((select array_agg(m.tag_id) from public.client_tag_members m where m.email = s.email), '{}'::uuid[]) as tags
      from summed s
      left join public.email_subscribers sub on sub.email = s.email
      left join public.client_loyalty l on l.email = s.email
  ),
  kept as (
    select t.*
      from typed t
     where (not owner or coalesce(p_answer, 'all') = 'all' or (p_answer = 'subscribed') = (t.subscribed is true))
       and (coalesce(p_type, '') = '' or (p_type = 'loyal' and t.is_loyal) or (tag is not null and tag = any (t.tags)))
  )
  select k.email, k.name, k.phone, k.locale, k.bookings, k.sessions, k.upcoming, k.last_session, k.first_booked,
         case when owner then k.paid end,
         k.services,
         case when not owner then null when k.subscribed is true then 'yes' when k.subscribed is false then 'no' else 'notAsked' end,
         k.is_loyal, k.by_owner, k.tags,
         count(*) over ()
    from kept k
   order by
     case when p_sort = 'paid' and owner then k.paid end desc nulls last,
     case when p_sort = 'sessions' then k.sessions end desc nulls last,
     case when p_sort = 'sessions' then k.bookings end desc nulls last,
     coalesce(k.upcoming, k.last_session, k.first_booked) desc,
     k.email
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who can be picked (tags, hand-picked campaigns, offers): added and plan holders too
-- ---------------------------------------------------------------------------

create or replace function public.marketing_people()
returns table (email text, name text, answer text)
language sql
stable
security definer
set search_path = ''
as $$
  with booked as (
    select distinct on (b.contact_email) b.contact_email as email, b.contact_name as name
      from public.bookings b
     where b.status not in ('held', 'expired') or b.made_by is not null
     order by b.contact_email, b.created_at desc
  ),
  planned as (
    select distinct on (s.email) s.email, nullif(s.contact_name, '') as name
      from public.client_subscriptions s
     order by s.email, s.created_at desc
  ),
  everyone as (
    select booked.email from booked
    union
    select c.email from public.clients c
    union
    select planned.email from planned
    union
    select s.email from public.email_subscribers s where s.subscribed is not null
    union
    select m.email from public.client_tag_members m
  )
  select e.email,
         coalesce(booked.name, c.name, planned.name, s.name, '') as name,
         case s.subscribed when true then 'yes' when false then 'no' else 'notAsked' end as answer
    from everyone e
    left join booked on booked.email = e.email
    left join public.clients c on c.email = e.email
    left join planned on planned.email = e.email
    left join public.email_subscribers s on s.email = e.email;
$$;

-- ---------------------------------------------------------------------------
-- The account: its profile's empty fields from the team's record, once
-- ---------------------------------------------------------------------------

-- Fills `p_user`'s profile from the client record under `p_email`: only the
-- fields still empty (name, phone, gender, birth details), and only once
-- (`filled_profile_at`). Before the profile exists (the triggers on a new
-- account run in name order), nothing is marked, so the account page's next
-- `claim_my_bookings()` does it. Never stops a sign-in: a problem is only a
-- warning. Internal: not callable from the website.
create or replace function public.fill_profile_from_client(p_user uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.clients;
  filled integer;
begin
  if p_user is null or coalesce(btrim(p_email), '') = '' then
    return;
  end if;
  select * into c from public.clients where email = lower(btrim(p_email)) and filled_profile_at is null for update;
  if c.email is null then
    return;
  end if;
  update public.profiles p
     set full_name = case when btrim(p.full_name) = '' then c.name else p.full_name end,
         phone = case when btrim(p.phone) = '' then c.phone else p.phone end,
         gender = coalesce(p.gender, c.gender),
         birth_details = coalesce(p.birth_details, c.birth_details)
   where p.id = p_user;
  get diagnostics filled = row_count;
  if filled > 0 then
    update public.clients set filled_profile_at = now() where email = c.email;
  end if;
exception when others then
  raise warning 'profile not filled from the client record: %', sqlerrm;
end;
$$;

revoke execute on function public.fill_profile_from_client(uuid, text) from public, anon, authenticated;

-- Guest bookings join the account once its email is proven (sign-up with
-- Google, the first sign-in code, or the account page's claim_my_bookings());
-- at that same moment the profile is filled from the client record.
create or replace function public.attach_guest_bookings(p_user uuid, p_email text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  attached integer;
begin
  if p_user is null or coalesce(btrim(p_email), '') = '' then
    return 0;
  end if;
  update public.bookings
    set user_id = p_user
    where user_id is null
      and contact_email = lower(btrim(p_email));
  get diagnostics attached = row_count;
  perform public.fill_profile_from_client(p_user, p_email);
  return attached;
end;
$$;

revoke execute on function public.attach_guest_bookings(uuid, text) from public, anon, authenticated;
