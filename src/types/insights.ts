import type { PaymentCategory, PaymentProblemKind } from "@/lib/insights/payment-problems";
import type { PlanWords } from "./subscription";

/**
 * What the Insights functions return (`20261218090000_insights.sql`;
 * docs/dashboard/SKILL.md → Insights). Money is in paise and null for team
 * members. `bucket` is an India date: a day, a week's Monday or a month's first.
 */

export type InsightsTab = "journey" | "website" | "revenue" | "consultations" | "payments" | "clients" | "plans";

/** `{ key: count }`, as the database adds them up (with "other" for the rest). */
export type CountMap = Record<string, number>;
export type Keyed = { key: string; count: number };

/** Where a client stands (`client_stage()`): every client is in one. */
export type ClientStage = "new" | "returning" | "drifting" | "lapsed";
export type ClientStages = Record<ClientStage, number>;
/** The clients a number on the Clients tab opens (`insights_client_rows`): a stage, a badge, or a month's new clients. */
export type ClientList = ClientStage | "loyal" | "onPlan" | "cohort" | "ending";

export type ClientsInsights = {
  /** Each stage at the period's end, and at its start (new = first booked in the period before). */
  stages: { now: ClientStages; before: ClientStages };
  /** Across the stages, today. */
  badges: { loyal: number; onPlan: number };
  series: { bucket: string; new: number; returning: number }[];
  /** All clients per bucket in the period before (the ghost line). */
  seriesBefore: { bucket: string; clients: number }[];
  /** The last 12 months' new clients, newest first; `back` = how many booked again within 1, 2, 3, 6 and 12 months (null until that has passed). */
  cohorts: { month: string; clients: number; back: (number | null)[] }[];
  /** New clients by where their first booking came from (a website source, `team` or `untracked`). */
  origins: Keyed[];
  /** Owners: who paid most in the period; the team: most sessions held (`paise` null). */
  top: { email: string; name: string; sessions: number; paise: number | null }[];
  everClients: number;
  repeatClients: number;
  daysToReturn: number | null;
  langs: CountMap;
  signups: number;
  added: number;
};

/** A client in a list (`insights_client_rows`); money (all they've paid, less refunds) is null for the team. */
export type ClientRowItem = {
  email: string;
  name: string;
  phone: string | null;
  firstAt: string | null;
  /** Their second booking that went through. */
  backAt: string | null;
  lastSeen: string | null;
  /** Their next session booked ahead. */
  aheadAt: string | null;
  sessions: number;
  subscribed: boolean;
  /** The plan or pack ending soon (the `ending` list only). */
  planName: string | null;
  planEndsAt: string | null;
  paise: number | null;
};

/** One offer's bookings in a period (`offer_results()`); discount and money null for the team. */
export type OfferResult = { id: string; name: string; code: string | null; uses: number; free: number; newClients: number; discount: number | null; paise: number | null };
export type OfferTotals = Omit<OfferResult, "id" | "name" | "code">;

/** Insights → Offers & plans (`insights_plans`). */
export type PlansInsights = {
  offers: OfferResult[];
  totals: { now: OfferTotals; before: OfferTotals };
  /** Visitors a day who typed a code on a booking page, and whether it worked. */
  codes: { tried: number; worked: number; failed: number };
  plans: {
    active: { plans: number; packs: number };
    endingSoon: number;
    started: { plans: number; packs: number; bought: number; free: number };
    /** Plans and packs that ended in the period, and how many of those clients started another by 30 days after. */
    renewals: { ended: number; renewed: number };
    credits: { given: number; used: number; unused: number };
    links: { sent: number; paid: number; expired: number; waiting: number };
    checkouts: { started: number; paid: number };
    paise: number | null;
  };
};

/** The Website tab's reviews and saved kundlis (`insights_website_extras`). */
export type WebsiteExtras = { reviews: { received: number; shown: number }; kundlis: number };

export type PaymentCounts = { errors: number; dropped: number; notOpened: number; paid: number };

export type PaymentsInsights = {
  now: PaymentCounts;
  before: PaymentCounts;
  series: { bucket: string; errors: number; dropped: number; notOpened: number }[];
  /** All problems per bucket in the period before (the ghost line). */
  seriesBefore: { bucket: string; problems: number }[];
  categories: { key: PaymentCategory; count: number }[];
  /** Each gateway's problems, and its payments that went through (its own failure rate). */
  gateways: { key: string; errors: number; dropped: number; notOpened: number; paid: number }[];
  /** Failed tries by method (`count`) and payments that went through with it (`paid`), lower-case. */
  methods: (Keyed & { paid: number })[];
  outcomes: { recovered: number; other: number; open: number; lost: number };
  /** Of each outcome, how many came back to the website after their last failed try. */
  cameBack: { recovered: number; other: number; open: number; lost: number };
  tries: { one: number; two: number; more: number };
  /** Problems older than 13 months, kept only as monthly totals. */
  older: number;
};

/** Paid in the end (or booked the same consultation again), booked something else, can still pay, or never paid. */
export type PaymentOutcome = "recovered" | "other" | "open" | "lost";

/** "Who had trouble paying" narrowed by how it ended, or to those who came back to the website ("back"). */
export type PaymentProblemFilter = PaymentOutcome | "all" | "back";

/**
 * Website visits by someone who had trouble paying, after their last failed try
 * (`payment_comeback()`): when the first started and where it came from, how
 * many, and the latest (their journey, and whether they're on the site now).
 */
export type PaymentComeback = {
  at: string;
  visits: number;
  source: string;
  campaign: string | null;
  linkName: string | null;
  visit: string;
  seenAt: string | null;
};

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
  /** The plan's name in each language (null for older orders), for the WhatsApp message in the client's language. */
  planWords: PlanWords | null;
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
  /** Came back to the website after the last failed try (null: not seen since). */
  cameBack: PaymentComeback | null;
  reminders: PaymentReminder[];
  tries: PaymentTry[];
};

export type PaymentProblemsPage = { total: number; rows: PaymentProblemRow[] };

export type InsightsData = {
  journey: JourneyInsights;
  clients: ClientsInsights;
  website: SourcesInsights;
  revenue: RevenueInsights;
  consultations: ConsultationsInsights;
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

// ---------------------------------------------------------------------------
// Step 2: the Command centre (`20261225090000_insights_command_centre.sql`)
// ---------------------------------------------------------------------------

/** A period's headline numbers. `signedIn` is null for periods older than the 90 days visits are kept; `money` for the team. */
export type PulseParts = {
  visitors: number;
  signedIn: number | null;
  bookings: number;
  fromVisits: number;
  sessions: number;
  money: number | null;
};

/** On pace for (owners, this month): money in so far, payment links waiting, the usual for the days left (null before 8 weeks of money), the goal. */
export type Pace = { received: number; waiting: number; expected: number | null; daysLeft: number; goal: number | null; total: number };

export type PulseInsights = {
  owner: boolean;
  /** Visitors from the visits themselves (each once); false: from the daily totals. */
  exact: boolean;
  now: PulseParts;
  before: PulseParts;
  series: { bucket: string; visitors: number; bookings: number; sessions: number; money: number | null }[];
  /** The team's own test bookings and plans in the period (left out of every number). */
  tests: number;
  pace: Pace | null;
  best: { bookings: boolean; money: boolean | null; visitorsDay: { day: string; visitors: number } | null };
  /** The first day the website's visits were counted. */
  since: string | null;
};

export type AttentionKey = "requests" | "refunds" | "interested" | "failures" | "visitors" | "source";

/** Something that needs a look: a to-do (until handled) or a warning (with "Got it"). `value` grows when it gets worse. */
export type AttentionItem = {
  key: AttentionKey;
  kind: "todo" | "warning";
  value: number;
  /** The usual week (failures, visitors) or the bookings it brought in 8 weeks (source). */
  usual?: number;
  /** The oldest request's wait. */
  hours?: number;
  source?: string;
};

export type AttentionInsights = { owner: boolean; items: AttentionItem[] };

/** The free tools as Insights names them (`FREE_TOOLS` in src/lib/insights/journey.ts; a test keeps them equal). */
export type FreeToolKey = "kundli" | "milan" | "manglik" | "panchang" | "rashifal";
/** A free tool's steps on the Free tools card: opened, got a result (Rashifal: read a sign), took the PDF, tapped an "Ask Siddhesh" nudge, went on to book. */
export type ToolStep = "opened" | "used" | "pdf" | "asked" | "booked";
/** What can open a tool's visits: a step, or `card` (the visits that saw the corner nudge card). */
export type ToolDrillStep = ToolStep | "card";
/** Rashifal's periods, as its pages name them. */
export type RashiPeriod = "today" | "tomorrow" | "weekly" | "monthly";

/** One tool's visitors at each step (`booked`: null for periods older than the visits). */
/** The corner nudge card for one tool: visitors who saw it, asked and tapped Book from it, and booked after seeing it (null for periods older than the visits). */
export type ToolCardCounts = { seen: number; asked: number; book: number; booked: number | null };

/** One tool's visitors at each step (`booked`: null for periods older than the visits) and its nudge card (missing in days rolled before the card). */
export type ToolFunnel = { key: FreeToolKey; opened: number; used: number; pdf: number; asked: number; booked: number | null; card?: ToolCardCounts };

/** A signed-in client who used a free tool and hasn't booked since (`did`: a result, or the PDF; `detail`: the Rashifal sign read, "weekly|mesh"). */
export type ToolPersonRowItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  locale: "en" | "hi" | "mr";
  visit: string;
  startedAt: string;
  tool: FreeToolKey;
  did: "used" | "pdf";
  detail: string | null;
};

/** The Free tools card (`insights_tools`): each tool's steps, Rashifal's signs read ("period|rashi"), the period before, and who to follow up with. */
export type ToolsInsights = {
  exact: boolean;
  tools: ToolFunnel[];
  rashis: { key: string; visitors: number }[];
  before: ToolFunnel[] | null;
  follow: RowsPage<ToolPersonRowItem>;
};

/** One visit in a person's journey (`insights_person`): where it came from, its pages and steps in order, and the booking it led to. */
export type PersonVisit = Omit<ClientVisit, "booking"> & {
  newVisitor: boolean;
  lang: "en" | "hi" | "mr";
  booking: { id: string; service: string; status: string } | null;
};

/** A person's journey (`insights_person`): who (a signed-in client, else null), their totals, where they first came from, and every visit kept (newest first, up to 100). */
export type PersonJourney = {
  person: { id: string; name: string | null; email: string; phone: string | null } | null;
  ref: string;
  browsers: number;
  visits: number;
  views: number;
  /** Time on the site over all their visits. */
  seconds: number;
  firstAt: string;
  lastAt: string;
  newVisitor: boolean;
  steps: number;
  first: { source: string; medium: string | null; campaign: string | null; link: string | null; linkName: string | null; landing: string };
  device: "mobile" | "tablet" | "desktop";
  city: string | null;
  rows: PersonVisit[];
};

/** A recent visitor (`insights_recent_visitors`): one browser, each once, with its latest visit (opens their journey), its visits, pages and furthest step in the period, and the client when one signed in. */
export type RecentVisitorRowItem = {
  visitor: string;
  visit: string;
  lastAt: string;
  visits: number;
  views: number;
  steps: number;
  newVisitor: boolean;
  source: string;
  device: "mobile" | "tablet" | "desktop";
  city: string | null;
  person: { id: string; name: string | null; email: string } | null;
  /** When the browser last said anything about that visit, pings included; null once it left. */
  seenAt: string | null;
};

/** Recent visitors' narrowing: the Journey tab's chips, signed-in clients only, a name, email or website code. */
export type RecentVisitorFilter = { source: string | null; device: "mobile" | "tablet" | "desktop" | null; signed?: boolean; search?: string | null };

/** One person on the website now (`insights_live`): their live visit, the page they're on and since when, where they came from, how far they've got, the signed-in client. */
export type LiveRowItem = {
  visitor: string;
  visit: string;
  startedAt: string;
  seenAt: string;
  page: string;
  pageAt: string;
  views: number;
  steps: number;
  newVisitor: boolean;
  source: string;
  linkName: string | null;
  device: "mobile" | "tablet" | "desktop";
  city: string | null;
  person: { id: string; name: string | null; email: string } | null;
};

/** Live now (`insights_live`): how many are on the website now, today's visitors (Home's quiet line), and the people, newest arrival first (100 at most). */
export type LiveInsights = { count: number; today: number; rows: LiveRowItem[] };

/** Who a journey is about: a visit tapped in a list, or a client by email. */
export type PersonKey = { visit: string } | { email: string };

/** The lists every number opens (`insights_rows`). */
export type RowsList = "bookings" | "fromVisits" | "sessions" | "tests" | "money" | "visits" | "signedIn" | "requests" | "links" | "interested";

export type BookingRowItem = {
  id: string;
  reference: string;
  createdAt: string;
  startsAt: string;
  name: string;
  email: string;
  service: string;
  status: string;
  how: "website" | "team" | "free" | "credit";
  source: string | null;
  confirmBy: string | null;
  expiresAt: string | null;
  paise: number | null;
};

export type MoneyRowItem = {
  kind: "booking" | "plan" | "credits" | "refund";
  way: string;
  day: string;
  at: string;
  paise: number;
  bookingId: string | null;
  subscriptionId: string | null;
  service: string | null;
  plan: string | null;
  gateway: string | null;
  method: string | null;
  offer: string | null;
  email: string;
  name: string;
  reason: string | null;
};

export type VisitRowItem = {
  id: string;
  startedAt: string;
  lastAt: string;
  newVisitor: boolean;
  source: string;
  medium: string | null;
  campaign: string | null;
  landing: string;
  device: "mobile" | "tablet" | "desktop";
  lang: "en" | "hi" | "mr";
  city: string | null;
  views: number;
  steps: number;
  person: { id: string; name: string; email: string } | null;
};

export type PersonRowItem = { id: string; name: string; email: string; phone: string; visits: number; lastAt: string; steps: number };

export type InterestedRowItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  locale: "en" | "hi" | "mr";
  visit: string;
  startedAt: string;
  lastAt: string;
  steps: number;
  service: string | null;
};

/** One page of a list; `subscribed` (client lists) = how many of all of them get marketing emails. */
export type RowsPage<T> = { total: number; paise?: number; visitors?: number; subscribed?: number; rows: T[] };

/** The Journey tab's path steps, in order (each counts visits that got there or further). */
export type JourneyPathStep = "visits" | "looked" | "consultation" | "book" | "time" | "details" | "pay" | "booked";
/** How far a visit got, for the Flow. */
export type JourneyOutcome = "looked" | "book" | "chat" | "booked";
export type JourneyFlowLink = { source: string; outcome: JourneyOutcome; visits: number };
/** Other things a visit can do, each opening its visits. */
export type JourneyExtra = "whatsapp" | "call" | "tool" | "plan";

export type JourneyInsights = {
  /** Per visit (the period is within the 90 days visits are kept); false: visitors per day from the daily totals, without filters or Flow. */
  exact: boolean;
  path: { step: JourneyPathStep; visits: number }[];
  /** The period before, the same filters (null when it isn't exact). */
  before: { step: JourneyPathStep; visits: number }[] | null;
  side: { whatsapp: number; call: number; tool: number; toolBooked: number | null; toolUsed: number; toolPdf: number; plan: number };
  /** The sources to filter by (top 8 with visits) and the devices (null when not exact). */
  sources: { key: string; visits: number }[];
  devices: Record<"mobile" | "tablet" | "desktop", number> | null;
  flow: JourneyFlowLink[];
  /** Signed-in clients interested but who didn't book (the list: insights_rows('interested')). */
  interested: number;
};

/** What narrows the Journey (and the visits a step opens). */
export type JourneyFilter = { source: string | null; device: "mobile" | "tablet" | "desktop" | null };
/** The visits behind a step, an outcome, a source or a device. */
export type VisitFilter = JourneyFilter & { step: JourneyPathStep | JourneyExtra | null; outcome: JourneyOutcome | null };

/** A visit's or booking's channel (`utm_medium`, or worked out from the source), source, campaign and content; '' is none (no channel: direct). */
export type Origin = { medium: string; source: string; campaign: string; content: string };
/** The levels of Website's drill-down, in order. */
export type OriginLevel = keyof Origin;

/** One channel → source → campaign → content: its visits (null for periods older than the 90 days visits are kept), chats, bookings and the money they brought in (owners). */
export type OriginRow = Origin & { visits: number | null; chats: number; bookings: number; paise: number | null };

/** A campaign: visits (daily totals), bookings, where it mostly came from, and the first and last day it was seen (ever; null when no visit had it). */
export type WebsiteCampaign = {
  campaign: string;
  source: string | null;
  medium: string | null;
  visits: number;
  bookings: number;
  paise: number | null;
  firstDay: string | null;
  lastDay: string | null;
};

/** Insights → Website (`insights_sources`). Money is null for the team. */
export type SourcesInsights = {
  owner: boolean;
  /** Per visit (the period is within the 90 days visits are kept); false: bookings by origin and each channel's visits from the daily totals. */
  exact: boolean;
  /** `offSite`: bookings not from the website (added by the team, WhatsApp without a code). */
  totals: { visits: number; chats: number | null; bookings: number; paise: number | null; offSite: number; offSitePaise: number | null };
  /** At most 300, the most visits first. */
  rows: OriginRow[];
  /** Older periods: each channel's visits ("none": direct). */
  mediums: CountMap | null;
  campaigns: WebsiteCampaign[];
  series: { bucket: string; visitors: number }[];
  seriesBefore: { bucket: string; visitors: number }[];
  pages: CountMap;
  devices: CountMap;
  langs: CountMap;
  cities: CountMap;
  /** Different signed-in clients (null for older periods). */
  signedIn: number | null;
  /** The first day the website's visits were counted. */
  since: string | null;
};

/** The visits or bookings behind a Website row: null is any, '' is none. */
export type OriginFilter = { list: "visits" | "bookings" } & { [K in OriginLevel]: string | null };

/** A period's money in parts (paise; refunds positive). */
export type RevenueParts = { online: number; direct: number; plans: number; refunds: number; net: number };
/** One India day's money in parts (only days that had any). */
export type RevenueDay = Omit<RevenueParts, "net"> & { day: string };
export type MoneyBy = { key: string; paise: number; count: number };

/** Insights → Revenue (`insights_revenue`, owners): the money ledger, by the day money moved. */
export type RevenueInsights = {
  now: RevenueParts;
  before: RevenueParts;
  days: RevenueDay[];
  daysBefore: RevenueDay[];
  /** Full price − our offers − gateways' own offers − refunds = net. */
  waterfall: { full: number; offers: number; gateways: number; refunds: number; net: number };
  /** By consultation: money in less refunds, payments, refunds. */
  services: (MoneyBy & { refunds: number })[];
  gateways: MoneyBy[];
  methods: MoneyBy[];
  offers: { key: string; count: number; discount: number; paise: number }[];
  refundReasons: MoneyBy[];
};

/** How a booking was made (`booking_way()`). */
export type BookingWay = "website" | "whatsapp" | "team" | "free" | "credit";

/** One consultation in a period. Money (owners; null for the team): what its bookings really earn (credits at their plan's price), and its sessions held in the period. */
export type ConsultationRow = {
  slug: string;
  combo: boolean;
  bookings: number;
  free: number;
  credit: number;
  paise: number | null;
  creditPaise: number | null;
  sessions: number;
  sessionsPaise: number | null;
};

/** Insights → Consultations (`insights_consultations`). */
export type ConsultationsInsights = {
  owner: boolean;
  total: number;
  before: number;
  /** Sessions held in the period. */
  held: number;
  services: ConsultationRow[];
  ways: Record<BookingWay, number>;
  series: { bucket: string; bookings: number }[];
  seriesBefore: { bucket: string; bookings: number }[];
  /** `day`: 1 Monday … 7 Sunday; `hour`: 0–23, India time; sessions held or coming. */
  heat: { day: number; hour: number; count: number }[];
  leadDays: number | null;
  waitHours: number | null;
  rescheduled: number;
  /** The last 365 India days (whatever the period): bookings made and money in (owners). */
  year: { day: string; bookings: number; paise: number | null }[];
  yearFrom: string;
};
