/**
 * Offers and discounts (docs/offers/SKILL.md): Siddhesh's sales and codes,
 * the prices the website shows with them, and a booking's quote.
 */
import type { Locale } from "./i18n";


/** A sale applies by itself; a code is typed when paying (or a link fills it in). */
export type OfferKind = "sale" | "code";

/** Who an offer is for: everyone, new clients, Loyal clients, a tag, or clients picked by hand. */
export type OfferAudience = "all" | "new" | "loyal" | "tag" | "chosen";

/** How much it takes off: a percentage (optionally at most so much) or a fixed amount. */
export type OfferDiscount =
  | { type: "percent"; percent: number; maxDiscountPaise: number | null }
  | { type: "flat"; flatPaise: number };

/**
 * What an offer is for: all consultations, single consultations only, combos
 * only, or **subscription plans** (`plans` targets plans, not consultations;
 * the other scopes never touch plans).
 */
export type OfferAppliesTo = "all" | "singles" | "combos" | "plans";

/** What pricing needs from an offer (the backend's rows and the dashboard's drafts both have it). */
export type OfferRule = {
  discount: OfferDiscount;
  /** The consultations (slugs) it's for; null: all of them (as `appliesTo` says). */
  services: string[] | null;
  /** Used when `services` is null. */
  appliesTo: OfferAppliesTo;
  startsAt: string;
  /** Null: no end date. */
  endsAt: string | null;
  paused: boolean;
  archivedAt: string | null;
};

/** An offer as the dashboard edits it (the `offers` row). */
export type Offer = OfferRule & {
  id: string;
  /** Shown to clients as typed, in every language. */
  name: string;
  kind: OfferKind;
  /** Codes only: uppercase letters, digits and hyphens. */
  code: string | null;
  audience: OfferAudience;
  tagId: string | null;
  /** Emails, for `chosen`. */
  chosen: string[];
  /** Bookings that may use it, in all and per client; null: no limit. */
  maxUses: number | null;
  perClient: number | null;
  /** In the website's top banner (offers for everyone only). */
  banner: boolean;
  createdAt: string;
  updatedAt: string;
};

/** A sale (or a code in the banner) the website shows, from `GET /api/offers`. */
export type PublicOffer = {
  id: string;
  name: string;
  kind: OfferKind;
  /** Codes in the banner only. */
  code: string | null;
  discount: OfferDiscount;
  /** Null: all consultations (as `appliesTo` says). */
  services: string[] | null;
  appliesTo: OfferAppliesTo;
  endsAt: string | null;
  banner: boolean;
  /** Sales: each consultation's price with the offer, in paise, by slug. */
  prices: Record<string, number>;
};

/** What happened to a code typed when paying. */
export type OfferCodeStatus =
  | "applied"
  | "unknown"
  | "ended"
  | "not_started"
  | "paused"
  | "not_for_this"
  | "not_for_you"
  | "used_up"
  | "already_used"
  /** It's valid, but a sale already takes more off. */
  | "better_offer_applied";

/** The offer a quote applied. */
export type QuotedOffer = {
  id: string;
  name: string;
  kind: OfferKind;
  /** The code, when a code applied. */
  code: string | null;
  endsAt: string | null;
  /** For this client only (new clients, Loyal, a tag, hand-picked): it applied by itself once they gave their email. */
  personal: boolean;
};

/** A consultation's price for one client, as the backend works it out (and charges). */
export type OfferQuote = {
  pricePaise: number;
  discountPaise: number;
  payPaise: number;
  offer: QuotedOffer | null;
  code: { code: string; status: OfferCodeStatus } | null;
  /** Set when the client's email has a plan credit covering this consultation at this time: it's booked free with the credit, not paid. */
  credit: { plan: string } | null;
};

/**
 * The offer a booking was made with, as it was then (owners; `offer_details`):
 * later edits to the offer change nothing here.
 */
export type BookedOffer = {
  name: string;
  kind: OfferKind;
  /** The code, for a code (the client typed it, or a link filled it in). */
  code: string | null;
  audience: OfferAudience;
  discount: OfferDiscount;
  /** What it took off this booking. */
  discountPaise: number;
};

/**
 * An offer the payment gateway applied at its own checkout, as the gateway
 * reported it (owners; `gateway_offer_details`): a Cashfree offer, a bank's
 * or card's offer at Razorpay.
 */
export type GatewayOfferDetails = {
  /** The gateway ("cashfree", "razorpay"). */
  provider: string;
  /** Its id at the gateway ("offer_…"), to find it in the gateway's dashboard. */
  id: string | null;
  code: string | null;
  title: string | null;
  description: string | null;
  /** The gateway's kind of offer, as it names it (Cashfree: DISCOUNT, CASHBACK, DISCOUNT_AND_CASHBACK, NO_COST_EMI). */
  type: string | null;
  /** Taken off what the client paid: what the order asked less what was charged. */
  discountPaise: number;
  /** Given back to the client later by the gateway or their bank; not taken off what Siddhesh receives here. */
  cashbackPaise: number;
};

/**
 * A consultation's Book link while a sale may run (`SaleBookLink`): on
 * WhatsApp, its message asks for the offer price.
 */
export type SaleLinkInfo = {
  slug: string;
  priceInr: number;
  service: string;
  duration: string;
  template: string;
  free: string;
  locale: Locale;
  extra?: string;
};

/** Where a free tool's result card books its consultation (`toolBooking()`), the way the site books today. */
export type ToolBooking = { href: string; sale: SaleLinkInfo };
