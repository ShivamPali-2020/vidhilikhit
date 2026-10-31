-- Phase 3, second step: gender on the profile, and the welcome email.
--
-- * profiles.gender: 'male' or 'female' (or not given). Kundli Milan puts the
--   person's own details on that side of the form.
-- * profiles.welcomed_at: when the welcome email went out, so it goes once.
--   The backend claims it with the person's own session (claim_welcome) and
--   gives it back if the email couldn't be sent (release_welcome).

alter table public.profiles
  add column gender text check (gender in ('male', 'female')),
  add column welcomed_at timestamptz;

comment on column public.profiles.gender is
  'male | female, or null when not given. Kundli Milan fills the person''s own side from it.';
comment on column public.profiles.welcomed_at is
  'When the welcome email was sent (claim_welcome). Null = not sent yet.';

-- The website may change gender; welcomed_at only through the functions below.
grant update (gender) on table public.profiles to authenticated;

-- Marks the signed-in person as welcomed and returns what the email needs —
-- once, and only after their email is proven. Returns no row otherwise.
create or replace function public.claim_welcome()
returns table (email text, full_name text, locale text, gender text)
language sql
security definer
set search_path = ''
as $$
  update public.profiles p
     set welcomed_at = now()
   where p.id = (select auth.uid())
     and p.welcomed_at is null
     and exists (
       select 1 from auth.users u
        where u.id = p.id and u.email_confirmed_at is not null
     )
  returning p.email, p.full_name, p.locale, p.gender;
$$;

-- Gives a fresh claim back when the email couldn't be sent, so the next visit tries again.
create or replace function public.release_welcome()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles
     set welcomed_at = null
   where id = (select auth.uid())
     and welcomed_at > now() - interval '10 minutes';
$$;

revoke execute on function public.claim_welcome(), public.release_welcome() from public, anon;
grant execute on function public.claim_welcome(), public.release_welcome() to authenticated;
