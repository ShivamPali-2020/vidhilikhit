/**
 * Subscription plans and clients' subscriptions (docs/subscriptions/SKILL.md).
 * Self-contained (no imports): the backend reads the same types.
 */

/** Words Siddhesh types, in English and optionally Hindi and Marathi (English shows where those are empty). */
export type PlanWords = { en: string; hi?: string; mr?: string };

/**
 * One line of a plan: credits for one consultation, or a pool shared by
 * several ("any 3 of Career, Prasna, Vastu"). Its `id` never changes, so
 * bookings and the team's changes stay with it.
 */
export type PlanLine = { id: string; services: string[]; credits: number };

/** How long a plan lasts from its start. */
export type PlanValidity = { count: number; unit: "days" | "months" };

/** A plan as the dashboard edits it and the backend sells or assigns it (`subscription_plans`). */
export type SubscriptionPlan = {
  id: string;
  name: PlanWords;
  description: PlanWords | null;
  ribbon: PlanWords | null;
  pricePaise: number;
  /** Siddhesh's typed Worth (the crossed-out price), or null to use today's prices. */
  worthPaise: number | null;
  validity: PlanValidity;
  lines: PlanLine[];
  /** Listed on the website's plans page (else only by its link, or assigned). */
  shown: boolean;
  /** New clients can get it. */
  active: boolean;
  position: number;
  archivedAt: string | null;
  createdAt: string;
};

/** What a client's subscription keeps of its plan (`client_subscriptions.snapshot`). */
export type PlanSnapshot = {
  name: PlanWords;
  description?: PlanWords;
  ribbon?: PlanWords;
  lines: PlanLine[];
  validity: PlanValidity;
};

/** A plan given or bought, or credits given without a plan (a credit pack: no plan behind it, its label as the name). */
export type SubscriptionKind = "plan" | "credits";

/** How a subscription came: bought on the website, or assigned in the dashboard; and how it was paid. */
export type SubscriptionSource = "purchased" | "assigned";
export type SubscriptionPaidBy = "online" | "outside" | "free";

/** Where a subscription stands now: starting later, running, running with 30 days or less left, ended, or cancelled. */
export type SubscriptionState = "upcoming" | "active" | "ending" | "ended" | "cancelled";

/** One line's credits now: as given, what the team changed, held by requests, used by sessions, and what's left. */
export type LineBalance = {
  id: string;
  services: string[];
  /** Credits given in all (the plan's plus the team's changes). */
  total: number;
  /** The team's changes alone (+ given, − taken back). */
  adjusted: number;
  /** Held by requests waiting for Siddhesh. */
  waiting: number;
  /** Used by confirmed, done or missed sessions. */
  used: number;
  left: number;
};

/** A client's subscription as the website, the dashboard and the backend show it. */
export type ClientSubscription = {
  id: string;
  email: string;
  contactName: string;
  locale: "en" | "hi" | "mr";
  planId: string | null;
  /** A plan, or a credit pack (its label is `plan.name`). */
  kind: SubscriptionKind;
  plan: PlanSnapshot;
  startsAt: string;
  endsAt: string;
  status: "active" | "cancelled";
  source: SubscriptionSource;
  paidBy: SubscriptionPaidBy;
  /** Null for team members and the client's own page (only owners see money). */
  amountPaise: number | null;
  note: string | null;
  createdAt: string;
  lines: LineBalance[];
};

/**
 * A payment link for credits not paid (yet): credits that become the client's
 * once they pay on the link's page. Owners only (it holds the amount).
 */
export type CreditLink = {
  id: string;
  email: string;
  contactName: string;
  contactPhone: string;
  locale: "en" | "hi" | "mr";
  plan: PlanSnapshot;
  startsAt: string;
  endsAt: string;
  amountPaise: number;
  payBy: string;
  /** `waiting`: can be paid; `expired`: not paid by `payBy`; `cancelled`: taken back. */
  state: "waiting" | "expired" | "cancelled";
  createdAt: string;
  madeByName: string | null;
};

/** One change the team made to a subscription (`subscription_events`). */
export type SubscriptionEvent = {
  id: number;
  /**
   * `payment_details`: how a plan paid directly was paid changed (owners; the
   * values aren't kept here). `refunded` / `refund_changed` / `refund_removed`:
   * a refund by hand recorded, changed or removed (owners; what changed is in the note).
   */
  kind: "granted" | "adjusted" | "extended" | "cancelled" | "payment_details" | "refunded" | "refund_changed" | "refund_removed";
  lineId: string | null;
  credits: number | null;
  fromEndsAt: string | null;
  toEndsAt: string | null;
  note: string | null;
  byName: string | null;
  createdAt: string;
};

/** A credit picked for a booking: which subscription and which of its lines. */
export type CreditChoice = { subscriptionId: string; lineId: string };

/** A consultation a plan credit can book, as the account page's plan booking flow needs it. */
export type PlanBookableService = {
  slug: string;
  name: string;
  durationMinutes: number;
  /** Its built-in form (null for a combo, whose own form is `form`). */
  asks: "birth" | "couple" | "property" | "question" | null;
  /** A combo's form, or a single consultation's extra questions (empty for none). */
  form: import("./service").ComboFormItem[];
  /** How many consultations a combo covers (null for a single). */
  consultations: number | null;
};
