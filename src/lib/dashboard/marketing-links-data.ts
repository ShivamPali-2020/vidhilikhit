import { getSupabase } from "@/lib/supabase/client";
import type { LinkFields, LinkStory, MarketingLink, MarketingOverview, MarketingPeriod } from "@/types";

/**
 * The Marketing page's reads and writes (docs/dashboard/marketing.md),
 * straight to Supabase: links under row-level security (owners and the
 * team; never deleted), results through `marketing_overview()` and
 * `marketing_link_story()`, which add everything up in the database and
 * leave money out for the team. Every function throws on an error.
 */

const COLUMNS = "id, name, place, source, medium, content, occasion, campaign, page, lang, offer_code, created_by_name, created_at, archived_at";

type LinkRow = {
  id: string;
  name: string;
  place: string;
  source: string;
  medium: string | null;
  content: string | null;
  occasion: string | null;
  campaign: string | null;
  page: string;
  lang: MarketingLink["lang"];
  offer_code: string | null;
  created_by_name: string | null;
  created_at: string;
  archived_at: string | null;
};

const linkFrom = (row: LinkRow): MarketingLink => ({
  id: row.id,
  name: row.name,
  place: row.place,
  source: row.source,
  medium: row.medium,
  content: row.content,
  occasion: row.occasion,
  campaign: row.campaign,
  page: row.page,
  lang: row.lang,
  offerCode: row.offer_code,
  createdByName: row.created_by_name,
  createdAt: row.created_at,
  archivedAt: row.archived_at,
});

/** The columns New link and Edit write. */
type LinkWrite = Partial<Pick<LinkRow, "name" | "place" | "source" | "medium" | "content" | "occasion" | "campaign" | "page" | "lang" | "offer_code">>;

/** A link's fields as columns. */
export const rowOf = (fields: Partial<LinkFields>): LinkWrite => {
  const row: LinkWrite = {};
  if (fields.name !== undefined) row.name = fields.name.trim();
  if (fields.place !== undefined) row.place = fields.place;
  if (fields.source !== undefined) row.source = fields.source;
  if (fields.medium !== undefined) row.medium = fields.medium;
  if (fields.content !== undefined) row.content = fields.content;
  if (fields.occasion !== undefined) row.occasion = fields.occasion?.trim() || null;
  if (fields.campaign !== undefined) row.campaign = fields.campaign;
  if (fields.page !== undefined) row.page = fields.page;
  if (fields.lang !== undefined) row.lang = fields.lang;
  if (fields.offerCode !== undefined) row.offer_code = fields.offerCode;
  return row;
};

/** Every link and sent email campaign (owners) with what it brought over the period. */
export const loadMarketingOverview = async (days: MarketingPeriod): Promise<MarketingOverview> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("marketing_overview", { p_days: days });
  if (error) throw error;
  return data as unknown as MarketingOverview;
};

/** One link's story over the period, or null when there's no such link (or it's an email and they're on the team). */
export const loadLinkStory = async (link: string, days: MarketingPeriod): Promise<LinkStory | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("marketing_link_story", { p_link: link, p_days: days });
  if (error) throw error;
  return (data as unknown as LinkStory | null) ?? null;
};

/** Saves a new link; the database gives it its ID (its `utm_id`) and who made it. */
export const createLink = async (fields: LinkFields): Promise<MarketingLink> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("marketing_links").insert({ ...rowOf(fields), name: fields.name.trim(), place: fields.place, source: fields.source, page: fields.page }).select(COLUMNS).single();
  if (error) throw error;
  return linkFrom(data as unknown as LinkRow);
};

/** Changes a link: its name and occasion any time; where it points only while it has no visits (`link_in_use` otherwise). */
export const updateLink = async (id: string, fields: Partial<LinkFields>): Promise<MarketingLink> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("marketing_links").update(rowOf(fields)).eq("id", id).select(COLUMNS).single();
  if (error) throw error;
  return linkFrom(data as unknown as LinkRow);
};

/** Hides a link from the page (it still works and counts), or brings it back. */
export const archiveLink = async (id: string, archived: boolean): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("marketing_links")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw error;
};

/** The database refused to change where a link points because it has visits. */
export const isLinkInUse = (error: unknown): boolean => error instanceof Object && "message" in error && String((error as { message: unknown }).message).includes("link_in_use");

/** The offer codes a link can carry: running or coming up, not archived (owners; the team gets none). */
export const loadOfferCodes = async (): Promise<string[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("offers")
    .select("code, ends_at")
    .eq("kind", "code")
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  const now = Date.now();
  return (data as { code: string | null; ends_at: string | null }[]).filter((row) => row.code && (!row.ends_at || Date.parse(row.ends_at) > now)).map((row) => row.code!);
};
