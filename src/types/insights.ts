import type { PaymentCategory, PaymentProblemKind } from "@/lib/insights/payment-problems";

/**
 * What the Insights functions return (`20261218090000_insights.sql`;
 * docs/dashboard/SKILL.md → Insights). Money is in paise and null for team
 * members. `bucket` is an India date: a day, a week's Monday or a month's first.
 */

export type InsightsTab = "overview" | "bookings" | "money" | "clients" | "website" | "plans" | "payments";

/** `{ key: count }`, as the database adds them up (with "other" for the rest). */
export type CountMap = Record<string, number>;
export type Keyed = { key: string; count: number };

export type Headline = {
  bookings: number;
  sessions: number;
  newClients: number;
  visitors: number;
  paymentProblems: number;
  money: number | null;
};

export type OverviewInsights = {
  now: Headline;
  before: Headline;
  funnel: { visitors: number; consult: number; form: number; started: number; sent: number; confirmed: number; held: number; again: number };
  series: { bucket: string; bookings: number; sessions: number }[];
};

export type BookingsInsights = {
  total: number;
  before: number;
  statuses: { waiting: number; upcoming: number; done: number; noShow: number; declined: number; lapsed: number; cancelled: number; refunded: number };
  series: { bucket: string; made: number; confirmed: number; declined: number; cancelled: number }[];
  services: { slug: string; combo: boolean; count: number; held: number }[];
  ways: { website: number; free: number; credit: number; team: number };
  langs: CountMap;
  sources: Keyed[];
  /** `day`: 1 Monday … 7 Sunday; `hour`: 0–23, India time. */
  heat: { day: number; hour: number; count: number }[];
  leadDays: number | null;
  waitHours: number | null;
  rescheduled: number;
};

export type MoneyParts = { online: number; direct: number; plans: number; refunds: number; paidSessions: number; discounts: number; gatewayDiscounts: number };

export type MoneyInsights = {
  now: MoneyParts;
  before: MoneyParts;
  series: { bucket: string; online: number; direct: number; plans: number; refunds: number }[];
  services: { slug: string; paise: number; count: number }[];
  refundReasons: { key: string; count: number; paise: number }[];
};

export type ClientsInsights = {
  newNow: number;
  newBefore: number;
  active: number;
  returning: number;
  series: { bucket: string; new: number; returning: number }[];
  everClients: number;
  repeatClients: number;
  daysToReturn: number | null;
  langs: CountMap;
  top: { email: string; name: string; bookings: number; sessions: number; paise: number | null }[];
  signups: number;
  added: number;
  loyal: number;
};

export type PlansInsights = {
  active: { plans: number; packs: number };
  endingSoon: number;
  started: { plans: number; packs: number; bought: number; paid: number; free: number };
  credits: { given: number; used: number; unused: number };
  links: { sent: number; paid: number; cancelled: number; expired: number; waiting: number };
  checkouts: { started: number; paid: number };
  paise: number | null;
  offers: { id: string; name: string; uses: number; discount: number; paise: number }[] | null;
  marketing: { subscribers: number; joined: number; left: number; campaigns: number; emails: number } | null;
  reviews: { received: number; shown: number };
  kundlis: number;
};

export type SiteNumbers = { visitors: number; views: number; consult: number; form: number; tool: number };

export type WebsiteInsights = {
  now: SiteNumbers;
  before: SiteNumbers;
  series: { bucket: string; visitors: number; views: number }[];
  pages: CountMap;
  sources: CountMap;
  devices: CountMap;
  langs: CountMap;
  /** The first day counted (null before any visit). */
  since: string | null;
};

export type PaymentCounts = { errors: number; dropped: number; notOpened: number; paid: number };

export type PaymentsInsights = {
  now: PaymentCounts;
  before: PaymentCounts;
  series: { bucket: string; errors: number; dropped: number; notOpened: number }[];
  categories: { key: PaymentCategory; count: number }[];
  gateways: { key: string; errors: number; dropped: number; notOpened: number }[];
  methods: Keyed[];
  outcomes: { recovered: number; other: number; open: number; lost: number };
  tries: { one: number; two: number; more: number };
  /** Problems older than 13 months, kept only as monthly totals. */
  older: number;
};

/** Paid in the end (or booked the same consultation again), booked something else, can still pay, or never paid. */
export type PaymentOutcome = "recovered" | "other" | "open" | "lost";

/** A reminder the team sent someone who couldn't pay: an email, or a WhatsApp chat opened. */
export type PaymentReminder = { kind: "email" | "whatsapp"; at: string; by: string | null };

/** One failed try, as the gateway (or the browser) told it. */
export type PaymentTry = {
  at: string;
  kind: PaymentProblemKind;
  category: PaymentCategory;
  provider: string | null;
  method: string | null;
  code: string | null;
  reason: string | null;
  source: string | null;
};

/** Someone who had trouble paying, with every try. */
export type PaymentProblemRow = {
  bookingId: string | null;
  orderId: string | null;
  what: "booking" | "plan" | "credits";
  service: string | null;
  plan: string | null;
  startsAt: string | null;
  email: string;
  name: string;
  phone: string | null;
  locale: "en" | "hi" | "mr";
  paise: number | null;
  outcome: PaymentOutcome;
  lastAt: string;
  /** When the automatic "Having trouble paying?" email went. */
  followedUp: string | null;
  reminders: PaymentReminder[];
  tries: PaymentTry[];
};

export type PaymentProblemsPage = { total: number; rows: PaymentProblemRow[] };

export type InsightsData = {
  overview: OverviewInsights;
  bookings: BookingsInsights;
  money: MoneyInsights;
  clients: ClientsInsights;
  website: WebsiteInsights;
  plans: PlansInsights;
  payments: PaymentsInsights;
};

/** A visit a client made while signed in (`client_visits()`), for their page in the dashboard. */
export type ClientVisit = {
  id: string;
  startedAt: string;
  /** When it was last active. */
  lastAt: string;
  source: string;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  /** The saved Marketing link it came through, and that link's name. */
  link: string | null;
  linkName: string | null;
  landing: string;
  device: "mobile" | "tablet" | "desktop";
  city: string | null;
  views: number;
  /** Steps reached (`JOURNEY_STEPS` bits). */
  steps: number;
  /** `[seconds since the start, "view" or a step, detail]`: the first 80. */
  events: [number, string, string?][];
  /** The booking made in this visit. */
  booking: { id: string; reference: string } | null;
};

/** The latest website visit with a WhatsApp ref (`website_ref()`), for New booking. */
export type WebsiteRefVisit = {
  visit: string;
  visitor: string;
  ref: string;
  /** When that visit was last active. */
  at: string;
  source: string;
  campaign: string | null;
  landing: string;
  device: "mobile" | "tablet" | "desktop";
  city: string | null;
  /** It tapped WhatsApp. */
  whatsapp: boolean;
  /** All this visitor's visits (last 90 days), and the first. */
  visits: number;
  firstAt: string;
};
