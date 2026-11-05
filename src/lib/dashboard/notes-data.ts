import { getSupabase } from "@/lib/supabase/client";
import type { SentFile, TeamNote } from "@/types";

/**
 * Notes, straight to Supabase under row-level security: the team's private
 * notes about a client or a booking, and the note Siddhesh shares with a
 * client after their session (they read it on their account page; files go
 * with the notes email and are never stored, see `api.shareNotes`). Every
 * function throws on an error.
 */

type NoteRow = { id: string; client_email: string; booking_id: string | null; body: string; created_at: string; updated_at: string };
const noteFrom = (row: NoteRow): TeamNote => ({
  id: row.id,
  clientEmail: row.client_email,
  bookingId: row.booking_id,
  body: row.body,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** A client's team notes (all of them, or one booking's), newest first. */
export const loadTeamNotes = async (filter: { email: string } | { bookingId: string }): Promise<TeamNote[]> => {
  const supabase = await getSupabase();
  const query = supabase.from("team_notes").select("id, client_email, booking_id, body, created_at, updated_at");
  const { data, error } = await ("email" in filter ? query.eq("client_email", filter.email.toLowerCase()) : query.eq("booking_id", filter.bookingId)).order("created_at", {
    ascending: false,
  });
  if (error) throw error;
  return (data ?? []).map(noteFrom);
};

/** Adds a private note about a client (and one booking, when given). */
export const addTeamNote = async (note: { clientEmail: string; bookingId?: string | null; body: string }): Promise<TeamNote> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("team_notes")
    .insert({ client_email: note.clientEmail.toLowerCase(), booking_id: note.bookingId ?? null, body: note.body.trim() })
    .select("id, client_email, booking_id, body, created_at, updated_at")
    .single();
  if (error) throw error;
  return noteFrom(data);
};

/** Deletes a private note. */
export const deleteTeamNote = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("team_notes").delete().eq("id", id);
  if (error) throw error;
};

/** A booking's note for the client, when they were last emailed and the files sent with it (null: nothing written yet). */
export const loadSessionNote = async (bookingId: string): Promise<{ body: string; sharedAt: string | null; updatedAt: string; files: SentFile[] } | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("session_notes").select("body, shared_at, updated_at, files").eq("booking_id", bookingId).maybeSingle();
  if (error) throw error;
  return data
    ? { body: data.body, sharedAt: data.shared_at, updatedAt: data.updated_at, files: (data.files ?? []).map((file) => ({ name: file.name, size: file.size, sentAt: file.sent_at })) }
    : null;
};

/**
 * Saves a booking's note for the client (they can read it on their account page at once).
 * Not an upsert: only `body` may change on a saved note, and an upsert also
 * writes `booking_id`, which the database refuses. So: update the note, or add it.
 */
export const saveSessionNote = async (bookingId: string, body: string): Promise<void> => {
  const supabase = await getSupabase();
  const update = () => supabase.from("session_notes").update({ body: body.trim() }).eq("booking_id", bookingId).select("booking_id").maybeSingle();
  const updated = await update();
  if (updated.error) throw updated.error;
  if (updated.data) return;
  const inserted = await supabase.from("session_notes").insert({ booking_id: bookingId, body: body.trim() });
  if (!inserted.error) return;
  // Added from another tab in the meantime (one note per booking): update that one.
  if (inserted.error.code !== "23505") throw inserted.error;
  const retried = await update();
  if (retried.error) throw retried.error;
};
