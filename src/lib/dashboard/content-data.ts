import { getSupabase } from "@/lib/supabase/client";
import type { ContentDocument, ContentPublish, Json } from "@/types";

/**
 * The content store from the dashboard: drafts are read and saved straight to
 * Supabase (admins only, under row-level security); publishing goes through
 * the backend (`api.publish`), which also rebuilds the site. Every function
 * throws on an error.
 */

type Row = { key: string; draft: Json; published: Json; has_changes: boolean; updated_at: string; published_at: string | null };

const documentFrom = (row: Row): ContentDocument => ({
  key: row.key,
  draft: row.draft as Record<string, unknown>,
  published: row.published as Record<string, unknown>,
  hasChanges: row.has_changes,
  updatedAt: row.updated_at,
  publishedAt: row.published_at,
});

const COLUMNS = "key, draft, published, has_changes, updated_at, published_at";

/** Some documents by key (missing ones aren't returned: nothing was saved for them yet). */
export const loadDocuments = async (keys: string[]): Promise<ContentDocument[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("site_content").select(COLUMNS).in("key", keys);
  if (error) throw error;
  return (data ?? []).map(documentFrom);
};

/** Every document with saved changes that aren't live yet. */
export const loadPending = async (): Promise<ContentDocument[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("site_content").select(COLUMNS).eq("has_changes", true).order("key");
  if (error) throw error;
  return (data ?? []).map(documentFrom);
};

/** Saves a document's draft (its changes from the seed); live after the next publish. */
export const saveDraft = async (key: string, draft: Record<string, unknown>): Promise<ContentDocument> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("site_content")
    .upsert({ key, draft: draft as Json })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return documentFrom(data);
};

/** Throws a document's unpublished changes away (its draft goes back to what's live). */
export const discardDraft = async (document: Pick<ContentDocument, "key" | "published">): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("site_content")
    .update({ draft: document.published as Json })
    .eq("key", document.key);
  if (error) throw error;
};

/** The latest publish, or null before the first. */
export const loadLastPublish = async (): Promise<ContentPublish | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("content_publishes")
    .select("published_at, keys")
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? { publishedAt: data.published_at, keys: data.keys } : null;
};
