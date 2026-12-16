import type { Locale } from "./i18n";

/**
 * The dashboard's Marketing page (docs/dashboard/marketing.md): saved links
 * with their own results, and email campaigns shown the same way.
 */

/**
 * The emails to clients whose links to the website say which email they are
 * (`utm_campaign`, with `utm_source` and `utm_medium` "email"), so Insights
 * shows which email brought someone back. Email campaigns have their own
 * tags; emails to Siddhesh and the team (links into the dashboard) have none.
 */
export type ClientEmailName =
  | "welcome"
  | "client-added"
  | "booking-received"
  | "booking-confirmed"
  | "booking-moved"
  | "booking-declined"
  | "booking-cancelled"
  | "payment-link"
  | "payment-trouble"
  | "meeting-link"
  | "meeting-link-changed"
  | "session-reminder"
  | "session-notes"
  | "review-request"
  | "refund"
  | "refund-sent"
  | "plan-given"
  | "plan-ending"
  | "plan-unused"
  | "plan-ended"
  | "plan-refund-sent"
  | "credits-given"
  | "credits-payment-link"
  | "credits-ending"
  | "credits-unused"
  | "credits-ended";

/** Where a link is posted, by platform (each has its colour and mark). */
export type LinkPlatform = "instagram" | "facebook" | "youtube" | "whatsapp" | "google" | "print" | "email" | "other";

/** The New link tiles: where a link is posted. Each fills in the link's tags (`src/config/marketing.config.ts`). */
export type LinkPlaceKey = "instagram-bio" | "instagram-story" | "instagram-post" | "facebook" | "youtube" | "whatsapp-status" | "google-listing" | "print" | "other";

/** A place's platform and tags; `source` null for Other (typed). */
export type LinkPlace = { key: LinkPlaceKey; platform: LinkPlatform; source: string | null; medium: string | null; content: string | null };

/** The kinds of page a link can open (New link, step 2). */
export type LinkPageKind = "home" | "services" | "service" | "tool";

/** How far back the page counts: 7, 30 or 90 days, or ever (null). */
export type MarketingPeriod = 7 | 30 | 90 | null;

/** A saved link (`marketing_links`): its ID is the link's `utm_id`. */
export type MarketingLink = {
  id: string;
  name: string;
  place: string;
  source: string;
  medium: string | null;
  content: string | null;
  /** As typed ("Diwali 2026"), and the word in the link (`utm_campaign`). */
  occasion: string | null;
  campaign: string | null;
  /** After the language: "/", "/services/", "/services/career-consultation/". */
  page: string;
  lang: Locale;
  offerCode: string | null;
  createdByName: string | null;
  createdAt: string;
  archivedAt: string | null;
};

/** What a link or email brought over the period. `paise` is null for the team. */
export type LinkNumbers = {
  visits: number;
  visitors: number;
  newVisitors: number;
  /** Visits that looked at consultations (the list, a consultation or a booking page). */
  looked: number;
  bookPages: number;
  /** Visits that tapped WhatsApp or call. */
  chats: number;
  bookings: number;
  paise: number | null;
  /** India days ("2026-12-14"), ever. */
  firstVisit: string | null;
  lastVisit: string | null;
};

export type MarketingLinkCard = MarketingLink & LinkNumbers & { spark: number[] };

/** A sent email campaign, as a card (owners). */
export type EmailCampaignLink = { id: string; link: string; subject: string; kind: string; sentAt: string; recipients: number };
export type EmailLinkCard = EmailCampaignLink & LinkNumbers & { spark: number[] };

/** `marketing_overview()`. */
export type MarketingOverview = { owner: boolean; links: MarketingLinkCard[]; emails: EmailLinkCard[] };

/** A step in a link's live feed (anonymous, city only). */
export type LinkFeedItem = { at: string; city: string | null; isNew: boolean; what: string; detail: string | null };

/** `marketing_link_story()`: one link's story. */
export type LinkStory = {
  owner: boolean;
  kind: "link" | "email";
  link: (MarketingLink & { hasVisits: boolean }) | null;
  email: EmailCampaignLink | null;
  totals: LinkNumbers;
  days: { day: string; visits: number; chats: number }[];
  pages: Record<string, number>;
  services: Record<string, number>;
  cities: Record<string, number>;
  devices: Record<string, number>;
  bookings: { id: string; at: string; service: string; name: string; paise: number | null }[];
  feed: LinkFeedItem[];
};

/** What New link and Edit save. */
export type LinkFields = Pick<MarketingLink, "name" | "place" | "source" | "medium" | "content" | "occasion" | "campaign" | "page" | "lang" | "offerCode">;
