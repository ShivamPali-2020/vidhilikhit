-- Session files go by email, not into Storage (to keep within the free plan's
-- 1 GB). Siddhesh's files are attached to the notes email and never stored;
-- only their names and sizes are kept, so the dashboard and the client's
-- account can say what was sent and when. The note text stays as it was.
--
-- • session_notes.files: what was emailed, oldest first:
--   [{ "name": "chart.pdf", "size": 182044, "sent_at": "2026-11-05T15:05:00Z" }].
--   Written by the backend only (mark_session_notes_shared).
-- • Storage: the `session-files` bucket's policies go, so nothing more can be
--   uploaded or read there. Empty and delete the bucket itself in the
--   Supabase dashboard (Storage → session-files → Delete bucket): Supabase
--   doesn't allow deleting stored files from SQL.
-- See docs/dashboard/SKILL.md.

alter table public.session_notes
  add column files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array');

comment on table public.session_notes is
  'What Siddhesh shares with a client after their session: the note, and the names of the files emailed with it (`files`; the files themselves are never stored).';
comment on column public.session_notes.files is
  'Files emailed with the notes, oldest first: [{ name, size, sent_at }]. Backend only.';

-- The backend notes when it emailed the client, and which files went with it
-- (added to the list); returns the whole list.
drop function public.mark_session_notes_shared(uuid);

create function public.mark_session_notes_shared(p_booking uuid, p_files jsonb default '[]'::jsonb)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  update public.session_notes
     set shared_at = now(), files = files || coalesce(p_files, '[]'::jsonb)
   where booking_id = p_booking
  returning files;
$$;

revoke execute on function public.mark_session_notes_shared(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mark_session_notes_shared(uuid, jsonb) to service_role;

-- No more files in Storage.
drop policy if exists "Admins manage session files" on storage.objects;
drop policy if exists "Clients read their own sessions' files" on storage.objects;
