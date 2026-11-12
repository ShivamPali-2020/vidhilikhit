import { getSupabase } from "@/lib/supabase/client";
import { PAGE_SIZE, totalOf } from "./paging";
import type { DashboardReview, ListPage, ReviewStatus } from "@/types";

/**
 * The Reviews page's reads and writes, straight to Supabase (admins only,
 * under row-level security). Approved reviews show on the website after the
 * next publish. Every function throws on an error.
 */

const COLUMNS =
  "id, name, text, lang, service_slug, place, highlights, status, source, email, booking_id, position, approved_at, social_network, social_handle, social_public, created_at, updated_at";

type Row = {
  id: string;
  name: string;
  text: string;
  lang: DashboardReview["lang"];
  service_slug: string | null;
  place: string | null;
  highlights: string[] | null;
  status: ReviewStatus;
  source: DashboardReview["source"];
  email: string | null;
  booking_id: string | null;
  position: number | null;
  approved_at: string | null;
  social_network: NonNullable<DashboardReview["social"]>["network"] | null;
  social_handle: string | null;
  social_public: boolean;
  created_at: string;
  updated_at: string;
};

const reviewFrom = (row: Row): DashboardReview => ({
  id: row.id,
  name: row.name,
  text: row.text,
  lang: row.lang,
  serviceSlug: row.service_slug,
  place: row.place,
  highlights: row.highlights ?? [],
  status: row.status,
  source: row.source,
  email: row.email,
  bookingId: row.booking_id,
  position: row.position,
  approvedAt: row.approved_at,
  social: row.social_network && row.social_handle ? { network: row.social_network, handle: row.social_handle, shown: row.social_public } : null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Reviews waiting, shown on the website, or hidden (dashboard tab counts). */
export type ReviewCounts = Record<ReviewStatus, number>;

/** Approved reviews in website order: by position, then newest approved first. */
export const websiteOrder = (a: DashboardReview, b: DashboardReview): number =>
  (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) || (b.approvedAt ?? "").localeCompare(a.approvedAt ?? "");

/** One page of reviews for a tab and search, with per-tab counts from the database. */
export const loadReviewsPage = async (
  tab: ReviewStatus,
  query = "",
  offset = 0,
  limit = PAGE_SIZE,
): Promise<ListPage<DashboardReview> & { counts: ReviewCounts }> => {
  const supabase = await getSupabase();
  const [{ data, error }, countsResult] = await Promise.all([
    supabase.rpc("dashboard_reviews", { p_tab: tab, p_query: query.trim() || null, p_limit: limit, p_offset: offset }),
    supabase.rpc("dashboard_review_counts"),
  ]);
  if (error) throw error;
  if (countsResult.error) throw countsResult.error;
  const rows = (data ?? []) as (Row & { total: number })[];
  const rawCounts = countsResult.data?.[0];
  return {
    rows: rows.map(reviewFrom),
    total: totalOf(rows),
    counts: {
      pending: Number(rawCounts?.pending ?? 0),
      approved: Number(rawCounts?.approved ?? 0),
      hidden: Number(rawCounts?.hidden ?? 0),
    },
  };
};

/** Moves an approved review up (-1) or down (+1) in website order, across any page. */
export const moveApprovedReview = async (id: string, by: -1 | 1): Promise<boolean> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("move_approved_review", { p_id: id, p_by: by });
  if (error) throw error;
  return Boolean(data);
};

/** The fields the team may change. */
export type ReviewChange = Partial<Pick<DashboardReview, "name" | "text" | "lang" | "serviceSlug" | "place" | "highlights" | "status" | "position" | "social">>;

/** A social account as the table keeps it (none: all three cleared). */
const socialRow = (social: DashboardReview["social"]) =>
  social ? { social_network: social.network, social_handle: social.handle, social_public: social.shown } : { social_network: null, social_handle: null, social_public: false };

const rowChange = (change: ReviewChange) => ({
  ...(change.name !== undefined ? { name: change.name.trim() } : {}),
  ...(change.text !== undefined ? { text: change.text.trim() } : {}),
  ...(change.lang !== undefined ? { lang: change.lang } : {}),
  ...(change.serviceSlug !== undefined ? { service_slug: change.serviceSlug } : {}),
  ...(change.place !== undefined ? { place: change.place?.trim() || null } : {}),
  ...(change.highlights !== undefined ? { highlights: change.highlights } : {}),
  ...(change.status !== undefined ? { status: change.status } : {}),
  ...(change.position !== undefined ? { position: change.position } : {}),
  ...(change.social !== undefined ? socialRow(change.social) : {}),
});

/** Approves, hides, reorders or tidies a review; returns it as saved. */
export const updateReview = async (id: string, change: ReviewChange): Promise<DashboardReview> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("reviews").update(rowChange(change)).eq("id", id).select(COLUMNS).single();
  if (error) throw error;
  return reviewFrom(data);
};

/** A review a client sent another way (WhatsApp, Google), added with their permission; or ones from the old site. */
export const addReviews = async (
  reviews: (Pick<DashboardReview, "name" | "text" | "lang" | "serviceSlug" | "place" | "highlights"> & {
    source: "added" | "imported";
    position?: number;
    social?: DashboardReview["social"];
  })[],
): Promise<DashboardReview[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("reviews")
    .insert(
      reviews.map((review) => ({
        name: review.name.trim(),
        text: review.text.trim(),
        lang: review.lang,
        service_slug: review.serviceSlug,
        place: review.place?.trim() || null,
        highlights: review.highlights ?? [],
        source: review.source,
        status: "approved" as const,
        ...(review.social ? socialRow(review.social) : {}),
        ...(review.position !== undefined ? { position: review.position } : {}),
      })),
    )
    .select(COLUMNS);
  if (error) throw error;
  return (data ?? []).map(reviewFrom);
};

/** Deletes a review for good (spam). */
export const deleteReview = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("reviews").delete().eq("id", id);
  if (error) throw error;
};

/** How many reviews wait for a decision (the navigation's badge). */
export const countPendingReviews = async (): Promise<number> => {
  const supabase = await getSupabase();
  const { count, error } = await supabase.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending");
  if (error) throw error;
  return count ?? 0;
};

/** How many reviews changed since a time (null: ever) - changes the website shows only after a publish. */
export const countReviewChangesSince = async (since: string | null): Promise<number> => {
  const supabase = await getSupabase();
  let query = supabase.from("reviews").select("id", { count: "exact", head: true }).neq("status", "pending");
  if (since) query = query.gt("updated_at", since);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
};

/** Reviews a client sent with their email (the client's page). */
export const loadReviewsByEmail = async (email: string): Promise<DashboardReview[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("reviews").select(COLUMNS).eq("email", email.toLowerCase()).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(reviewFrom);
};
