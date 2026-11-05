import { getSupabase } from "@/lib/supabase/client";
import type { ClientTag, ClientTypes } from "@/types";

/**
 * Client types' reads and writes, straight to Supabase under row-level
 * security: everyone on the team reads them; only owners make tags, tag
 * clients and set Loyal (`set_loyalty()`). Who is Loyal by their sessions is
 * worked out from the bookings (`src/lib/clients/loyalty.ts`). Every function
 * throws on an error.
 */

/** All tags (by name), who has which, and owners' Loyal choices. */
export const loadClientTypes = async (): Promise<ClientTypes> => {
  const supabase = await getSupabase();
  const [tags, members, loyalty] = await Promise.all([
    supabase.from("client_tags").select("id, name").order("name"),
    supabase.from("client_tag_members").select("tag_id, email").limit(20000),
    supabase.from("client_loyalty").select("email, loyal").limit(5000),
  ]);
  if (tags.error) throw tags.error;
  if (members.error) throw members.error;
  if (loyalty.error) throw loyalty.error;
  const byEmail = new Map<string, string[]>();
  for (const row of members.data) byEmail.set(row.email, [...(byEmail.get(row.email) ?? []), row.tag_id]);
  return { tags: tags.data, members: byEmail, loyalty: new Map(loyalty.data.map((row) => [row.email, row.loyal])) };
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
