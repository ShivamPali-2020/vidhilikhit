import { bestOffer, coversPlan, coversService, discountFor, normalizeCode, notLiveReason } from "../../../../src/lib/offers/pricing.ts";
import type { BookedOffer, OfferAppliesTo, OfferAudience, OfferCodeStatus, OfferDiscount, OfferKind, OfferQuote, OfferRule, PublicOffer } from "../../../../src/types/offers.ts";
import type { Db } from "../supabase.ts";

const q = encodeURIComponent;

/** An `offers` row. */
export type OfferRow = {
  id: string;
  name: string;
  kind: OfferKind;
  code: string | null;
  discount_type: "percent" | "flat";
  percent: number | null;
  max_discount_paise: number | null;
  flat_paise: number | null;
  services: string[] | null;
  applies_to: OfferAppliesTo;
  audience: OfferAudience;
  tag_id: string | null;
  chosen: string[];
  starts_at: string;
  ends_at: string | null;
  max_uses: number | null;
  per_client: number | null;
  banner: boolean;
  paused: boolean;
  archived_at: string | null;
};

/** The offer a booking was made with, as the booking keeps it (`details`: the whole of it, as it was then). */
export type AppliedOffer = { id: string; label: string; discountPaise: number; details: BookedOffer };

const discountOf = (row: OfferRow): OfferDiscount =>
  row.discount_type === "flat" ? { type: "flat", flatPaise: row.flat_paise ?? 0 } : { type: "percent", percent: row.percent ?? 0, maxDiscountPaise: row.max_discount_paise };

const ruleOf = (row: OfferRow): OfferRule => ({
  discount: discountOf(row),
  services: row.services,
  appliesTo: row.applies_to,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  paused: row.paused,
  archivedAt: row.archived_at,
});

/** How a booking remembers its offer: the name, and the code for codes ("Diwali offer · DIWALI"). */
export const offerLabel = (offer: { name: string; code: string | null }) => (offer.code ? `${offer.name} · ${offer.code}` : offer.name).slice(0, 90);

/**
 * Siddhesh's sales and codes (docs/offers/SKILL.md): which run now, who
 * they're for, and what a consultation costs one client with the best of
 * them. The backend's quote is the price: the website only shows it, and
 * the order is made for it. Limits are counted here to answer clearly, and
 * held by the database as the booking is made.
 */
export const createOffers = (db: Db, deps: { now: () => number }) => {
  /** Offers not archived (whether each runs now is checked against its window). */
  const current = () => db.select<OfferRow>("offers?select=*&archived_at=is.null");

  /**
   * Bookings using each limited offer, in all and by this email, counted by
   * the database as `check_offer_limits()` counts them (`offer_use_counts()`;
   * any number of uses, no row limit).
   */
  const usesOf = async (rows: OfferRow[], email: string | null) => {
    const limited = rows.filter((row) => row.max_uses !== null || row.per_client !== null).map((row) => row.id);
    const uses = new Map<string, { total: number; mine: number }>();
    if (limited.length === 0) return uses;
    const counts = await db.rpc<{ offer_id: string; total: number; mine: number }[]>("offer_use_counts", { p_ids: limited, p_email: email });
    for (const row of counts) uses.set(row.offer_id, { total: Number(row.total), mine: Number(row.mine) });
    return uses;
  };

  /** Used up for everyone, or for this client; null while it has uses left. */
  const limitReached = (row: OfferRow, uses: Awaited<ReturnType<typeof usesOf>>, email: string | null): "used_up" | "already_used" | null => {
    const entry = uses.get(row.id);
    if (row.max_uses !== null && (entry?.total ?? 0) >= row.max_uses) return "used_up";
    if (row.per_client !== null && email && (entry?.mine ?? 0) >= row.per_client) return "already_used";
    return null;
  };

  /** Who an offer is for, asked once per quote (Loyal and tags only when needed, and only for this client). */
  const audienceCheck = (email: string | null) => {
    let loyal: Promise<boolean> | null = null;
    const tags = new Map<string, Promise<Set<string>>>();
    let returning: Promise<boolean> | null = null;
    return async (row: OfferRow): Promise<boolean> => {
      if (row.audience === "all") return true;
      if (!email) return false;
      switch (row.audience) {
        case "new":
          // New: never had a request go through (paid, free or paid to Siddhesh directly).
          returning ??= db
            .select<{ id: string }>(`bookings?select=id&contact_email=eq.${q(email)}&status=in.(awaiting_approval,confirmed,completed,no_show)&limit=1`)
            .then((rows) => rows.length > 0);
          return !(await returning);
        case "loyal":
          // Asked of the database for this one client (`client_is_loyal()`), never the whole list.
          loyal ??= db.rpc<boolean>("client_is_loyal", { p_email: email });
          return (await loyal) === true;
        case "tag": {
          if (!row.tag_id) return false;
          let members = tags.get(row.tag_id);
          if (!members) {
            members = db.select<{ email: string }>(`client_tag_members?select=email&tag_id=eq.${q(row.tag_id)}&email=eq.${q(email)}`).then((rows) => new Set(rows.map((item) => item.email)));
            tags.set(row.tag_id, members);
          }
          return (await members).has(email);
        }
        case "chosen":
          return row.chosen.some((item) => item.toLowerCase() === email);
      }
    };
  };

  return {
    /**
     * The sales running now for everyone, with each consultation's price
     * with them, and codes advertised in the banner: what the website shows
     * (`GET /offers`). Ones used up are left out.
     */
    live: async (services: { slug: string; priceInr: number; combo?: unknown }[]): Promise<PublicOffer[]> => {
      const at = deps.now();
      const rows = (await current()).filter((row) => row.audience === "all" && (row.kind === "sale" || row.banner) && notLiveReason(ruleOf(row), at) === null);
      const uses = await usesOf(rows, null);
      return rows
        .filter((row) => limitReached(row, uses, null) === null)
        .sort((a, b) => Number(b.banner) - Number(a.banner) || Date.parse(b.starts_at) - Date.parse(a.starts_at))
        .map((row) => ({
          id: row.id,
          name: row.name,
          kind: row.kind,
          code: row.kind === "code" ? row.code : null,
          discount: discountOf(row),
          services: row.services,
          appliesTo: row.applies_to,
          endsAt: row.ends_at,
          banner: row.banner,
          prices:
            row.kind === "sale"
              ? Object.fromEntries(
                  services
                    .filter((service) => coversService(ruleOf(row), service.slug, Boolean(service.combo)) && discountFor(discountOf(row), service.priceInr * 100) > 0)
                    .map((service) => [service.slug, service.priceInr * 100 - discountFor(discountOf(row), service.priceInr * 100)]),
                )
              : {},
        }));
    },

    /**
     * The best public sale on each plan now (docs/offers/SKILL.md → Plans):
     * `plans`-scope sales for everyone that are running, the one taking most
     * off each plan. For the website's plans band (a display discount - plans
     * are still given by hand). Keyed by plan id; plans with no sale are left out.
     */
    planSales: async (plans: { id: string; pricePaise: number }[]): Promise<Record<string, { label: string; offPaise: number }>> => {
      const at = deps.now();
      const rows = (await current()).filter((row) => row.kind === "sale" && row.audience === "all" && row.applies_to === "plans" && notLiveReason(ruleOf(row), at) === null);
      if (rows.length === 0) return {};
      const uses = await usesOf(rows, null);
      const open = rows.filter((row) => limitReached(row, uses, null) === null);
      const out: Record<string, { label: string; offPaise: number }> = {};
      for (const plan of plans) {
        const candidates = open
          .filter((row) => coversPlan(ruleOf(row), plan.id))
          .map((row) => ({ label: row.name, discountPaise: discountFor(discountOf(row), plan.pricePaise) }))
          .filter((candidate) => candidate.discountPaise > 0);
        const best = bestOffer(candidates);
        if (best) out[plan.id] = { label: best.label, offPaise: best.discountPaise };
      }
      return out;
    },

    /**
     * What a consultation costs one client: every sale running for them
     * (everyone's, and new-client, Loyal, tag or hand-picked ones once they
     * gave their email), and the code they typed. The one taking most off
     * applies (a typed code wins a tie). The code's own status says why it
     * didn't, when it didn't.
     */
    quote: async (input: { slug: string; pricePaise: number; combo?: boolean; email?: string | null; code?: string | null }): Promise<{ quote: OfferQuote; applied: AppliedOffer | null }> => {
      const at = deps.now();
      const email = input.email?.trim().toLowerCase() || null;
      const typed = input.code?.trim() ? normalizeCode(input.code) : null;
      const rows = await current();
      const forClient = audienceCheck(email);

      const typedRow = typed ? (rows.find((row) => row.code === typed && row.kind === "code") ?? null) : null;
      const sales = rows.filter((row) => row.kind === "sale" && notLiveReason(ruleOf(row), at) === null && coversService(ruleOf(row), input.slug, input.combo));
      const uses = await usesOf([...sales, ...(typedRow ? [typedRow] : [])], email);

      let codeStatus: OfferCodeStatus | null = null;
      if (input.code?.trim()) {
        if (!typed) codeStatus = "unknown";
        else if (!typedRow) {
          // A code from an archived offer has ended; anything else isn't a code.
          const archived = await db.select<{ id: string }>(`offers?select=id&code=eq.${q(typed)}&limit=1`);
          codeStatus = archived.length > 0 ? "ended" : "unknown";
        } else {
          codeStatus =
            notLiveReason(ruleOf(typedRow), at) ??
            (!coversService(ruleOf(typedRow), input.slug, input.combo) ? "not_for_this" : null) ??
            (!(await forClient(typedRow)) ? "not_for_you" : null) ??
            limitReached(typedRow, uses, email);
        }
      }

      const candidates = [
        ...(typedRow && codeStatus === null ? [typedRow] : []),
        ...(await Promise.all(sales.map(async (row) => ((await forClient(row)) && limitReached(row, uses, email) === null ? row : null)))).filter(
          (row): row is OfferRow => row !== null,
        ),
      ]
        .map((row) => ({ row, discountPaise: discountFor(discountOf(row), input.pricePaise) }))
        .filter((candidate) => candidate.discountPaise > 0);
      const best = bestOffer(candidates);
      if (typedRow && codeStatus === null) codeStatus = best?.row.id === typedRow.id ? "applied" : "better_offer_applied";

      const discountPaise = best?.discountPaise ?? 0;
      return {
        quote: {
          pricePaise: input.pricePaise,
          discountPaise,
          payPaise: input.pricePaise - discountPaise,
          offer: best
            ? {
                id: best.row.id,
                name: best.row.name,
                kind: best.row.kind,
                code: best.row.kind === "code" ? best.row.code : null,
                endsAt: best.row.ends_at,
                personal: best.row.audience !== "all",
              }
            : null,
          code: input.code?.trim() ? { code: typed ?? input.code.trim().slice(0, 20).toUpperCase(), status: codeStatus ?? "unknown" } : null,
          // Plan credits aren't the offer engine's business; the booking service fills this in when the email has one.
          credit: null,
        },
        applied: best
          ? {
              id: best.row.id,
              label: offerLabel(best.row),
              discountPaise,
              details: {
                name: best.row.name,
                kind: best.row.kind,
                code: best.row.kind === "code" ? best.row.code : null,
                audience: best.row.audience,
                discount: discountOf(best.row),
                discountPaise,
              },
            }
          : null,
      };
    },
  };
};

export type Offers = ReturnType<typeof createOffers>;
