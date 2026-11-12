import { getSupabase } from "@/lib/supabase/client";
import { PAGE_SIZE, readAll, totalOf } from "./paging";
import type { ListPage, Offer, OfferAppliesTo, OfferAudience, OfferKind, OfferRow } from "@/types";

/**
 * Offers' reads and writes (docs/offers/SKILL.md), straight to Supabase under
 * row-level security: owners only. The backend prices bookings with them;
 * how much each was used comes from the bookings that used it. Every
 * function throws on an error.
 */

const COLUMNS =
  "id, name, kind, code, discount_type, percent, max_discount_paise, flat_paise, services, applies_to, audience, tag_id, chosen, starts_at, ends_at, max_uses, per_client, banner, paused, archived_at, created_at, updated_at";

/** What the editor changes: the offer as a form. */
export type OfferFields = {
  name: string;
  kind: OfferKind;
  /** Codes only ("" for sales). */
  code: string;
  discountType: "percent" | "flat";
  percent: number | null;
  /** Percent offers: at most this much off (null: no cap). */
  maxDiscountPaise: number | null;
  flatPaise: number | null;
  /** Null: every consultation (as `appliesTo` says). */
  services: string[] | null;
  appliesTo: OfferAppliesTo;
  audience: OfferAudience;
  tagId: string | null;
  chosen: string[];
  startsAt: string;
  endsAt: string | null;
  maxUses: number | null;
  perClient: number | null;
  banner: boolean;
  paused: boolean;
};

export const offerFrom = (row: OfferRow): Offer => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  code: row.code,
  discount:
    row.discount_type === "flat" ? { type: "flat", flatPaise: row.flat_paise ?? 0 } : { type: "percent", percent: row.percent ?? 0, maxDiscountPaise: row.max_discount_paise },
  services: row.services,
  appliesTo: row.applies_to,
  audience: row.audience,
  tagId: row.tag_id,
  chosen: row.chosen,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  maxUses: row.max_uses,
  perClient: row.per_client,
  banner: row.banner,
  paused: row.paused,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** An offer as the editor's form. */
export const fieldsOf = (offer: Offer): OfferFields => ({
  name: offer.name,
  kind: offer.kind,
  code: offer.code ?? "",
  discountType: offer.discount.type,
  percent: offer.discount.type === "percent" ? offer.discount.percent : null,
  maxDiscountPaise: offer.discount.type === "percent" ? offer.discount.maxDiscountPaise : null,
  flatPaise: offer.discount.type === "flat" ? offer.discount.flatPaise : null,
  services: offer.services,
  appliesTo: offer.appliesTo,
  audience: offer.audience,
  tagId: offer.tagId,
  chosen: offer.chosen,
  startsAt: offer.startsAt,
  endsAt: offer.endsAt,
  maxUses: offer.maxUses,
  perClient: offer.perClient,
  banner: offer.banner,
  paused: offer.paused,
});

const rowOf = (fields: OfferFields) => ({
  name: fields.name.trim(),
  kind: fields.kind,
  code: fields.kind === "code" ? fields.code : null,
  discount_type: fields.discountType,
  percent: fields.discountType === "percent" ? fields.percent : null,
  max_discount_paise: fields.discountType === "percent" ? fields.maxDiscountPaise : null,
  flat_paise: fields.discountType === "flat" ? fields.flatPaise : null,
  services: fields.services,
  applies_to: fields.services === null ? fields.appliesTo : "all",
  audience: fields.audience,
  tag_id: fields.audience === "tag" ? fields.tagId : null,
  chosen: fields.audience === "chosen" ? fields.chosen.map((email) => email.trim().toLowerCase()) : [],
  starts_at: fields.startsAt,
  ends_at: fields.endsAt,
  max_uses: fields.maxUses,
  per_client: fields.perClient,
  // The banner is for offers everyone can use.
  banner: fields.audience === "all" && fields.banner,
  paused: fields.paused,
});

/** Every offer, newest first (archived ones too: the list shows them under Ended). */
export const loadOffers = async (): Promise<Offer[]> => {
  const supabase = await getSupabase();
  const rows = await readAll((from, to) => supabase.from("offers").select(COLUMNS).order("created_at", { ascending: false }).order("id").range(from, to));
  return (rows as OfferRow[]).map(offerFrom);
};

/** One offer, or null when there's none with this id. */
export const loadOffer = async (id: string): Promise<Offer | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("offers").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? offerFrom(data as OfferRow) : null;
};

/** A new offer, or the changes to one; the saved offer back. */
export const saveOffer = async (id: string | null, fields: OfferFields): Promise<Offer> => {
  const supabase = await getSupabase();
  const query = id ? supabase.from("offers").update(rowOf(fields)).eq("id", id) : supabase.from("offers").insert(rowOf(fields));
  const { data, error } = await query.select(COLUMNS).single();
  if (error) throw error;
  return offerFrom(data as OfferRow);
};

/** Finishes with an offer that was used: it stops at once and stays for the bookings that used it (its code is free again). */
export const archiveOffer = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("offers").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
};

/** Removes an offer nobody used (the database refuses one that was). */
export const deleteOffer = async (id: string): Promise<boolean> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("offers").delete().eq("id", id).select("id");
  if (error) throw error;
  return data.length > 0;
};

/** How an offer did: bookings that used it (held times and requests that didn't go ahead aren't counted), what it took off and what they paid. */
export type OfferUse = { uses: number; discountPaise: number; paidPaise: number };

/** Dashboard tabs for offers. */
export type OfferTab = "live" | "scheduled" | "ended";

/** Per-tab counts for offers, computed by the database. */
export type OfferCounts = Record<OfferTab, number>;

/** An offer together with its aggregate usage from bookings. */
export type DashboardOffer = { offer: Offer; use: OfferUse };

/** One page of offers for a tab and search, with per-tab counts and bounded usage totals from the database. */
export const loadOffersPage = async (
  tab: OfferTab,
  query = "",
  offset = 0,
  limit = PAGE_SIZE,
): Promise<ListPage<DashboardOffer> & { counts: OfferCounts }> => {
  const supabase = await getSupabase();
  const [{ data, error }, countsResult] = await Promise.all([
    supabase.rpc("dashboard_offers", { p_tab: tab, p_query: query.trim() || null, p_limit: limit, p_offset: offset }),
    supabase.rpc("dashboard_offer_counts"),
  ]);
  if (error) throw error;
  if (countsResult.error) throw countsResult.error;
  const rows = data ?? [];
  const rawCounts = countsResult.data?.[0];
  return {
    rows: rows.map((row) => ({
      offer: offerFrom(row),
      use: { uses: Number(row.uses), discountPaise: Number(row.discount_paise), paidPaise: Number(row.paid_paise) },
    })),
    total: totalOf(rows),
    counts: {
      live: Number(rawCounts?.live ?? 0),
      scheduled: Number(rawCounts?.scheduled ?? 0),
      ended: Number(rawCounts?.ended ?? 0),
    },
  };
};

/** Each offer's uses so far, by offer id (scoped to `ids` when given; `offer_usage_for()` / `offer_usage()`, owners). */
export const loadOfferUses = async (ids?: string[]): Promise<Map<string, OfferUse>> => {
  if (ids && ids.length === 0) return new Map();
  const supabase = await getSupabase();
  const { data, error } = ids ? await supabase.rpc("offer_usage_for", { p_ids: ids }) : await supabase.rpc("offer_usage");
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.offer_id, { uses: Number(row.uses), discountPaise: Number(row.discount_paise), paidPaise: Number(row.paid_paise) }]));
};

/** True when a save failed because the code belongs to another offer. */
export const isTakenCode = (error: unknown): boolean => typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
