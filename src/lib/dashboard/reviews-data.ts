import { getSupabase } from "@/lib/supabase/client";
import { readAll } from "./paging";
import type { DashboardReview, ReviewStatus } from "@/types";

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

/** Approved reviews in website order: by position, then newest approved first. */
export const websiteOrder = (a: DashboardReview, b: DashboardReview): number =>
  (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) || (b.approvedAt ?? "").localeCompare(a.approvedAt ?? "");

/** Every review (newest first; the page sorts each tab). */
export const loadReviews = async (): Promise<DashboardReview[]> => {
  const supabase = await getSupabase();
  const rows = await readAll((from, to) => supabase.from("reviews").select(COLUMNS).order("created_at", { ascending: false }).order("id").range(from, to));
  return rows.map(reviewFrom);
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

/** Saves the website order of the approved reviews (their positions, 0 first). */
export const saveOrder = async (ids: string[]): Promise<void> => {
  const supabase = await getSupabase();
  const results = await Promise.all(ids.map((id, position) => supabase.from("reviews").update({ position }).eq("id", id)));
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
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
