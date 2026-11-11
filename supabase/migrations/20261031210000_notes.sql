-- Phase 5 - notes: what the team keeps about clients, and what Siddhesh
-- shares with a client after their session.
--
-- • team_notes: private notes about a client (by email) or one of their
--   bookings. Only admins see them.
-- • session_notes: one per booking, written for the client (remedies, what to
--   remember), with files in the private Storage bucket `session-files`
--   under `<booking id>/`. The client sees both for their own bookings on
--   their account page; admins write them. `shared_at` records when the
--   client was emailed about them.
-- See docs/dashboard/SKILL.md.

-- ---------------------------------------------------------------------------
-- Team notes (private)
-- ---------------------------------------------------------------------------

create table public.team_notes (
  id uuid primary key default gen_random_uuid(),
  client_email text not null check (client_email = lower(btrim(client_email)) and client_email like '%_@_%' and char_length(client_email) <= 254),
  -- Set for a note about one booking; empty for a note about the client.
  booking_id uuid references public.bookings (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.team_notes is 'Private notes about a client or one booking. Admins only; clients never see them.';

create index team_notes_client_idx on public.team_notes (client_email, created_at desc);
create index team_notes_booking_idx on public.team_notes (booking_id) where booking_id is not null;

create trigger team_notes_stamp_editor
  before insert or update on public.team_notes
  for each row execute function public.stamp_editor();

alter table public.team_notes enable row level security;
revoke all on table public.team_notes from anon, authenticated;
grant select, delete on table public.team_notes to authenticated;
grant insert (client_email, booking_id, body) on table public.team_notes to authenticated;
grant update (body) on table public.team_notes to authenticated;

create policy "Admins see team notes" on public.team_notes for select to authenticated using ((select public.is_admin()));
create policy "Admins write team notes" on public.team_notes for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change team notes" on public.team_notes for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins remove team notes" on public.team_notes for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Session notes (shared with the client)
-- ---------------------------------------------------------------------------

create table public.session_notes (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 8000),
  -- When the client was last emailed about these notes (null: not yet).
  shared_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.session_notes is
  'What Siddhesh shares with a client after their session; files are in Storage `session-files/<booking id>/`.';

create trigger session_notes_stamp_editor
  before insert or update on public.session_notes
  for each row execute function public.stamp_editor();

-- True when the signed-in person's account holds this booking (its id as
-- text, so a Storage folder name that isn't an id is simply false).
create or replace function public.owns_booking(p_booking text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.bookings b where b.id::text = p_booking and b.user_id = (select auth.uid()));
$$;

revoke execute on function public.owns_booking(text) from public, anon;
grant execute on function public.owns_booking(text) to authenticated;

alter table public.session_notes enable row level security;
revoke all on table public.session_notes from anon, authenticated;
grant select, delete on table public.session_notes to authenticated;
grant insert (booking_id, body) on table public.session_notes to authenticated;
grant update (body) on table public.session_notes to authenticated;

create policy "Clients read notes on their own bookings; admins read all"
  on public.session_notes for select to authenticated
  using ((select public.is_admin()) or public.owns_booking(booking_id::text));
create policy "Admins write session notes" on public.session_notes for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change session notes" on public.session_notes for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins remove session notes" on public.session_notes for delete to authenticated using ((select public.is_admin()));

-- The backend notes when it emailed the client (secret key only).
create or replace function public.mark_session_notes_shared(p_booking uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.session_notes set shared_at = now() where booking_id = p_booking;
$$;

revoke execute on function public.mark_session_notes_shared(uuid) from public, anon, authenticated;
grant execute on function public.mark_session_notes_shared(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Session files (Storage)
-- ---------------------------------------------------------------------------

-- Private: files are read through short-lived signed links. Up to 10 MB each,
-- PDFs, pictures and text only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('session-files', 'session-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'])
on conflict (id) do nothing;

create policy "Admins manage session files"
  on storage.objects for all to authenticated
  using (bucket_id = 'session-files' and (select public.is_admin()))
  with check (bucket_id = 'session-files' and (select public.is_admin()));

create policy "Clients read their own sessions' files"
  on storage.objects for select to authenticated
  using (bucket_id = 'session-files' and public.owns_booking((storage.foldername(name))[1]));
