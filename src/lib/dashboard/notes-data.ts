import { getSupabase } from "@/lib/supabase/client";
import type { SessionFile, TeamNote } from "@/types";

/**
 * Notes, straight to Supabase under row-level security: the team's private
 * notes about a client or a booking, and what Siddhesh shares with a client
 * after their session (a note, and files in the private `session-files`
 * bucket, which the client reads on their account page). Every function
 * throws on an error.
 */

const BUCKET = "session-files";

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

/** A booking's note for the client and when they were last told (null: nothing written yet). */
export const loadSessionNote = async (bookingId: string): Promise<{ body: string; sharedAt: string | null; updatedAt: string } | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("session_notes").select("body, shared_at, updated_at").eq("booking_id", bookingId).maybeSingle();
  if (error) throw error;
  return data ? { body: data.body, sharedAt: data.shared_at, updatedAt: data.updated_at } : null;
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

/** The files shared for a booking, oldest first. */
export const listSessionFiles = async (bookingId: string): Promise<SessionFile[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.storage.from(BUCKET).list(bookingId, { sortBy: { column: "created_at", order: "asc" } });
  if (error) throw error;
  return (data ?? [])
    .filter((item) => item.id)
    .map((item) => ({
      path: `${bookingId}/${item.name}`,
      name: item.name,
      size: Number((item.metadata as { size?: number } | null)?.size ?? 0),
      type: String((item.metadata as { mimetype?: string } | null)?.mimetype ?? ""),
    }));
};

/** A file name Storage accepts: letters, numbers, dots, hyphens and underscores. */
const safeName = (name: string): string => {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name).normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "file";
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) : "";
  return extension ? `${base}.${extension}` : base;
};

/** Uploads a file for a booking (a same-named file is replaced). */
export const uploadSessionFile = async (bookingId: string, file: File): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.storage.from(BUCKET).upload(`${bookingId}/${safeName(file.name)}`, file, { upsert: true, contentType: file.type || undefined });
  if (error) throw error;
};

/** Removes a shared file. */
export const removeSessionFile = async (path: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw error;
};

/** A short-lived link to open or download a shared file. */
export const sessionFileLink = async (path: string, download = false): Promise<string> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300, download ? { download: true } : undefined);
  if (error) throw error;
  return data.signedUrl;
};
