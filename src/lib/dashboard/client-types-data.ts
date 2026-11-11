import { getSupabase } from "@/lib/supabase/client";
import type { ClientTag, ClientTypes } from "@/types";

/**
 * Client types' reads and writes, straight to Supabase under row-level
 * security: everyone on the team reads them; only owners make tags, tag
 * clients and set Loyal (`set_loyalty()`). Who is Loyal by their sessions is
 * worked out by the database (`dashboard_clients()`, `loyal_count()`; the
 * rule is `src/lib/clients/loyalty.ts`). Every function throws on an error.
 */

/** Emails per request when reading some clients' tags (keeps the address short). */
const EMAILS_PER_READ = 100;

/**
 * All tags (by name) with how many clients each holds, and for the clients
 * given (none by default), their tags and owners' Loyal choices.
 */
export const loadClientTypes = async (emails: readonly string[] = []): Promise<ClientTypes> => {
  const supabase = await getSupabase();
  const wanted = [...new Set(emails.map((email) => email.toLowerCase()))];
  const parts = Array.from({ length: Math.ceil(wanted.length / EMAILS_PER_READ) }, (_, index) => wanted.slice(index * EMAILS_PER_READ, (index + 1) * EMAILS_PER_READ));
  const [tags, sizes, ...reads] = await Promise.all([
    supabase.from("client_tags").select("id, name, shown, color, label").order("name"),
    supabase.rpc("client_tag_sizes"),
    ...parts.flatMap((part) => [supabase.from("client_tag_members").select("tag_id, email").in("email", part), supabase.from("client_loyalty").select("email, loyal").in("email", part)]),
  ]);
  if (tags.error) throw tags.error;
  if (sizes.error) throw sizes.error;
  const members = new Map<string, string[]>();
  const loyalty = new Map<string, boolean>();
  for (const read of reads) {
    if (read.error) throw read.error;
    for (const row of (read.data ?? []) as ({ tag_id: string; email: string } | { email: string; loyal: boolean })[]) {
      if ("tag_id" in row) members.set(row.email, [...(members.get(row.email) ?? []), row.tag_id]);
      else loyalty.set(row.email, row.loyal);
    }
  }
  const tagRows = (tags.data ?? []).map((row) => ({ id: row.id, name: row.name, shown: row.shown, color: row.color, label: (row.label ?? null) as ClientTag["label"] }));
  return { tags: tagRows, sizes: new Map((sizes.data ?? []).map((row) => [row.tag_id, Number(row.members)])), members, loyalty };
};

/** How many clients are Loyal now. */
export const loadLoyalCount = async (): Promise<number> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("loyal_count");
  if (error) throw error;
  return Number(data ?? 0);
};

/** A new tag. */
export const createTag = async (name: string): Promise<ClientTag> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("client_tags").insert({ name: name.trim() }).select("id, name").single();
  if (error) throw error;
  return data;
};

/** Renames a tag. */
export const renameTag = async (id: string, name: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("client_tags").update({ name: name.trim() }).eq("id", id);
  if (error) throw error;
};

/** Removes a tag from every client (campaigns to it then go to nobody). */
export const deleteTag = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("client_tags").delete().eq("id", id);
  if (error) throw error;
};

/** Puts a client in a tag. */
export const tagClient = async (tagId: string, email: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("client_tag_members").insert({ tag_id: tagId, email: email.toLowerCase() });
  if (error) throw error;
};

/** Takes a client out of a tag. */
export const untagClient = async (tagId: string, email: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("client_tag_members").delete().eq("tag_id", tagId).eq("email", email.toLowerCase());
  if (error) throw error;
};

/** Loyal (true), not Loyal (false), or back to the session count (null). */
export const setLoyalty = async (email: string, loyal: boolean | null): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_loyalty", { p_email: email, p_loyal: loyal });
  if (error) throw error;
};

/** A database refusal for a name that's taken (the unique index on tag names). */
export const isDuplicate = (error: unknown): boolean => typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
