/**
 * Types for Siddhesh's dashboard (`/dashboard/`). Admins read bookings,
 * payments, refunds and history straight from Supabase (row-level security
 * lets them see every client's); actions go through the backend.
 */
import type { BirthDetails } from "./astro";
import type { AvailabilitySettings } from "./booking";
import type { CalendarFlag } from "./calendar";
import type { BookingPaidBy, BookingStatus, DirectPaymentDetails, PaymentStatus, RefundState, RefundVia, ReviewStatus } from "./database";
import type { Locale } from "./i18n";
import type { BookedOffer, GatewayOfferDetails } from "./offers";
import type { WeeklyLocale } from "./weekly";
import type { BookingAsks, ComboFormItem } from "./service";

/** A booking as the dashboard shows it: the time, everything the client gave, and its payment. */
export type DashboardBooking = {
  id: string;
  reference: string;
  /** In someone's account (else a guest booking, which joins an account when that email signs in). */
  hasAccount: boolean;
  serviceSlug: string;
  startsAt: string;
  endsAt: string;
  /** `endsAt` plus the gap after the session: a confirmed session keeps others out until then. */
  busyUntil: string;
  status: BookingStatus;
  /** Null for team members: only owners see money (`booking_amounts()`). */
  amountPaise: number | null;
  /**
   * What it cost before offers and what they took off (owners; null for team
   * members). `listPaise` is null for bookings made in the dashboard.
   * `offer`: Siddhesh's offer as it was when booked; `gatewayOffer`: an offer
   * at the payment gateway as the gateway reported it (a cashback one takes
   * nothing off).
   */
  price: {
    listPaise: number | null;
    offerDiscountPaise: number;
    gatewayDiscountPaise: number;
    offer: BookedOffer | null;
    gatewayOffer: GatewayOfferDetails | null;
  } | null;
  /** The offer it was booked with ("Diwali offer · DIWALI") and an offer at the payment gateway: names only, the team sees them too. */
  offerId: string | null;
  offerLabel: string | null;
  gatewayOffer: string | null;
  meetUrl: string | null;
  /** While awaiting approval: confirm before this, or it's declined by itself. */
  confirmBy: string | null;
  /** Made in the dashboard by the team (else the client booked online). */
  madeByTeam: boolean;
  /** Online (through the payment gateway), paid to Siddhesh directly, or free. */
  paidBy: BookingPaidBy;
  /** A payment link's deadline (held bookings made by the team). */
  holdExpiresAt: string | null;
  /** When the client booked. */
  createdAt: string;
  /** The client's language (their emails go out in it). */
  locale: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  birth: BirthDetails | null;
  partner: BirthDetails | null;
  address: string;
  question: string;
  /** A combo: how many consultations, and the answers to its form (as it was when booked) in words. */
  combo: { consultations: number; answers: { section: string | null; label: string; value: string }[] } | null;
  /** A single consultation's extra questions as they were when booked (null for none), and their answers in words (empty for none). */
  questions: ComboFormItem[] | null;
  extra: { section: string | null; label: string; value: string }[];
  /**
   * Paid with a credit of a client's plan (`paidBy` = subscription): which
   * subscription, which line, and the plan's name then. `cancelled`: the plan
   * was cancelled since (read on the booking's page only; undefined elsewhere).
   */
  plan: { subscriptionId: string; lineId: string; label: string; cancelled?: boolean } | null;
  /** Its event was moved or deleted in Google Calendar (the booking's page asks what to do). */
  calendarFlag?: CalendarFlag | null;
  /** Null when there's none, or for team members (only owners see payments). */
  payment: DashboardPayment | null;
  /**
   * Paid directly (`paidBy` = outside): how and its reference, for invoices.
   * Owners only (`booking_direct_payments()`), and only on the booking's page;
   * undefined elsewhere and for team members.
   */
  directPayment?: DirectPaymentDetails;
};

/** A consultation the team can book for a client (hidden ones too, marked), with its English name. */
export type BookableService = {
  slug: string;
  name: string;
  priceInr: number;
  durationMinutes: number;
  asks: BookingAsks;
  hidden: boolean;
  /** A combo: its own form (asked instead of `asks`). */
  comboForm?: ComboFormItem[];
  /** A single consultation's extra questions (asked after `asks`). */
  questions?: ComboFormItem[];
};

/** A booking's online payment. */
export type DashboardPayment = {
  status: PaymentStatus;
  refundedPaise: number;
  /** The gateway it was made with ("razorpay", "cashfree", "phonepe"), and the order's and payment's ids there. */
  provider: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  method: string | null;
  /** Why the last attempt failed (the gateway's words), and when. */
  failureReason: string | null;
  failedAt: string | null;
};

/** One change in a booking's history (`booking_events`). */
export type BookingHistoryEntry = {
  id: number;
  kind: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus | null;
  note: string | null;
  createdAt: string;
};

/**
 * A refund of a booking or a plan (or a held payment the gateway released):
 * at the gateway, sent by hand (`byHand`, with how, its reference, the day it
 * was sent, the note and who recorded it), or still to send by hand (`owed`).
 */
export type DashboardRefund = {
  id: string;
  amountPaise: number;
  status: RefundState;
  reason: string;
  createdAt: string;
  byHand: boolean;
  via: RefundVia | null;
  reference: string | null;
  /** The India date it was sent ("2026-12-15"). */
  refundedOn: string | null;
  note: string | null;
  byName: string | null;
  /** A gateway refund stuck on its way that an owner marked done by hand. */
  replacedByHand: boolean;
};

/** A refund still to send by hand (the gateway refused it), with its booking: the owners' home list. */
export type OwedRefund = { id: string; amountPaise: number; createdAt: string; bookingId: string; contactName: string; serviceSlug: string; reference: string };

/** How a request's time stands against the others. */
export type RequestStanding = {
  /** The confirmed session already in this time (gap included), if any. */
  takenBy: DashboardBooking | null;
  /** Other requests for an overlapping time. */
  others: DashboardBooking[];
};

/** Someone who can open the dashboard (`public.team()`). */
export type TeamMember = {
  email: string;
  /** Empty: shown by email. */
  name: string;
  isOwner: boolean;
  /** Gets booking emails (new requests, cancellations). */
  notify: boolean;
  /** Gets the Monday Insights email (only ever true for owners). */
  weeklyEmail: boolean;
  /** The Monday email's language. */
  weeklyLocale: WeeklyLocale;
  /** Gets urgent Insights pushes. */
  urgentPush: boolean;
  addedAt: string;
  /** Null until they first sign in. */
  lastSignInAt: string | null;
};

/** The Availability page's saved state: the settings in force and whether they were saved in the dashboard yet. */
export type SavedAvailability = {
  settings: AvailabilitySettings;
  /** False while `booking.config.ts` still applies (nothing saved yet). */
  saved: boolean;
  updatedAt: string | null;
};

/** One document of the content store (`public.site_content`): its saved changes and what's live. */
export type ContentDocument = {
  /** `site`, `services`, `services:<lang>`, `pages`, `layout:<page>`. */
  key: string;
  /** Saved changes from the seed (being edited). */
  draft: Record<string, unknown>;
  /** The changes that are live. */
  published: Record<string, unknown>;
  /** Saved changes that aren't live yet. */
  hasChanges: boolean;
  updatedAt: string;
  publishedAt: string | null;
};

/** A publish (`public.content_publishes`). */
export type ContentPublish = {
  publishedAt: string;
  keys: string[];
};

/** A client review as the dashboard manages it (`public.reviews`). */
export type DashboardReview = {
  id: string;
  name: string;
  text: string;
  lang: "en" | "hi" | "mr";
  serviceSlug: string | null;
  place: string | null;
  /** Phrases copied exactly from the text, each shown under a gold marker on the website. */
  highlights: string[];
  status: ReviewStatus;
  source: "client" | "added" | "imported";
  /** Private: only the team sees it. */
  email: string | null;
  bookingId: string | null;
  position: number | null;
  approvedAt: string | null;
  /** The reviewer's social account (optional); `shown`: on the website with the review, as they chose. */
  social: { network: "instagram" | "facebook" | "youtube" | "x" | "linkedin"; handle: string; shown: boolean } | null;
  createdAt: string;
  updatedAt: string;
};

/** Everyone who booked, by email, from their bookings (`src/lib/dashboard/clients.ts`). */
export type ClientSummary = {
  /** Lowercase; the client's key. */
  email: string;
  /** From their latest booking. */
  name: string;
  phone: string;
  locale: string;
  /** Paid bookings (requests, sessions, cancelled ones), unfinished payments left out. */
  bookings: number;
  /** Sessions held. */
  sessions: number;
  /** The next confirmed session, if any. */
  upcoming: string | null;
  /** The latest session held. */
  lastSession: string | null;
  firstBooked: string;
  /** Charged minus refunded, in paise; null for team members (only owners see money). */
  paidPaise: number | null;
  /** Consultations booked, most recent first. */
  services: string[];
};

/** Whether a client ever signed in to their account: "used", "ready" (the team made it, nobody signed in yet), or null (no account). */
export type ClientAccountState = "used" | "ready" | null;

/**
 * A client's profile as the team sees it: their one record, with what they set
 * themselves and what the team typed when adding (by hand, or while booking for
 * them or giving them a plan) or correcting them.
 */
export type ClientRecord = {
  email: string;
  name: string;
  phone: string;
  locale: string;
  gender: "male" | "female" | null;
  birth: BirthDetails | null;
  /** Who added them, as the team knows them (null when not known, or they weren't added). */
  addedByName: string | null;
  /** When the team added them, else when they made their account. */
  createdAt: string;
};

/** One row of the Clients page (`dashboard_clients()`): the sums, their Loyal and tags, and (owners) what they said about emails. */
export type ClientRow = ClientSummary & {
  /** Owners only; null for team members. */
  answer: "yes" | "no" | "notAsked" | null;
  loyal: boolean;
  /** An owner decided (rather than the session count). */
  loyalByOwner: boolean;
  tagIds: string[];
};

/** One page of a list the database pages (`docs/supabase/SKILL.md` → Lists at scale), and how many match in all. */
export type ListPage<T> = { rows: T[]; total: number };

/** A private note from the team (`public.team_notes`). */
export type TeamNote = {
  id: string;
  clientEmail: string;
  bookingId: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
};



/** Someone who said yes (or later no) to marketing emails (`public.email_subscribers`, owners only). */
export type Subscriber = {
  email: string;
  name: string;
  locale: Locale;
  subscribed: boolean;
  /** How it last changed: the booking tick box, their account page, the team, or the email's unsubscribe link. */
  changedBy: "booking" | "account" | "team" | "link";
  changedAt: string;
};

/** Someone a campaign or offer could be picked for (`dashboard_people()`): their name and answer about emails, and whether they're in the tag asked about. */
/** Clients handed from an Insights list to New offer (`client-handover.ts`): their emails, the list's name, and when. */
export type ClientHandover = { emails: string[]; list: string; at: number };

export type PickablePerson = { email: string; name: string; answer: "yes" | "no" | "notAsked"; inTag: boolean };

/** Who a campaign would go to (`campaign_audience_summary()`): counts, the first who get it, and (everyone, Loyal) the first never asked. */
export type AudienceSummary = {
  group: number;
  getting: number;
  yes: number;
  notAsked: number;
  saidNo: number;
  preview: { email: string; name: string }[];
  unasked: { email: string; name: string }[];
};

/** A campaign's recipients by where each stands (`campaign_send_counts()`). */
export type SendCounts = { queued: number; sending: number; sent: number; failed: number; skipped: number; total: number };

/** What a campaign is: offers, greetings, newsletters, blog posts or business updates (for the list). */
export type CampaignKind = "offer" | "greeting" | "newsletter" | "blog" | "update";

/** A marketing email (`public.email_campaigns`) with its counts. */
export type Campaign = {
  id: string;
  kind: CampaignKind;
  subject: string;
  body: string;
  /** Everyone subscribed or the Loyal clients who are; a tag's clients or the chosen emails, subscribed or not (never anyone who unsubscribed). */
  audience: "all" | "chosen" | "loyal" | "tag";
  chosen: string[];
  /** The tag (audience `tag`); null once the tag is removed. */
  tagId: string | null;
  status: "draft" | "scheduled" | "sending" | "sent" | "cancelled";
  sendAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  recipients: number;
  sent: number;
  failed: number;
  unsubscribed: number;
  /** Files attached to every email (kept in Storage only until it has gone out). */
  attachments: CampaignFile[];
  createdAt: string;
  updatedAt: string;
};

/**
 * One recipient of a campaign (`public.email_campaign_sends`): waiting, being
 * sent, sent, failed (with the email service's reason) or skipped (they
 * unsubscribed before their turn); with the name it greeted them by, its
 * language, and whether they got it picked by hand rather than subscribed.
 */
export type CampaignSend = {
  campaignId: string;
  email: string;
  status: "queued" | "sending" | "sent" | "failed" | "skipped";
  error: string | null;
  sentAt: string | null;
  name: string | null;
  locale: Locale | null;
  picked: boolean;
};

/** A campaign a client got, for their page. */
export type ClientCampaign = { send: CampaignSend; campaign: Pick<Campaign, "id" | "kind" | "subject" | "status" | "startedAt" | "finishedAt"> };

/** A file attached to a campaign: the name clients see, where it's stored (`campaign-files/<id>/<path>`), its size and type. */
export type CampaignFile = { name: string; path: string; size: number; type: string };

/** A tag owners put clients in (`public.client_tags`). */
export type ClientTag = { id: string; name: string; shown?: boolean; color?: import("@/lib/clients/badges").BadgeColor; label?: { en: string; hi?: string; mr?: string } | null };

/**
 * The tags (with how many clients each holds), and for the clients asked
 * about, their tags and owners' Loyal choices (`client_tag_members`,
 * `client_loyalty`; never everyone's at once).
 */
export type ClientTypes = {
  tags: ClientTag[];
  /** How many clients each tag holds, by tag id. */
  sizes: Map<string, number>;
  /** Tag ids by email (the clients asked about). */
  members: Map<string, string[]>;
  /** An owner's choice about Loyal, by email (otherwise the session count decides). */
  loyalty: Map<string, boolean>;
};
