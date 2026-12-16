import { LINK_PLACES, LINK_TOOLS, MARKETING_RULES } from "@/config/marketing.config";
import { cleanSource, cleanWord } from "@/lib/insights/visits";
import type { EmailLinkCard, LinkFields, LinkNumbers, LinkPageKind, LinkPlace, LinkPlaceKey, LinkPlatform, Locale, MarketingLinkCard } from "@/types";

/**
 * The Marketing page's rules (docs/dashboard/marketing.md), pure so they're
 * tested: which platform a link is, the best links first, badges, the one
 * friendly tip, grouping by occasion, and the mini funnel's widths.
 */

const DAY_MS = 24 * 60 * 60_000;

/** A place's config (Other for one no longer listed). */
export const placeOf = (key: string): LinkPlace => LINK_PLACES.find((place) => place.key === key) ?? LINK_PLACES.at(-1)!;

/** A link's platform, from where it's posted. */
export const platformOf = (place: string): LinkPlatform => placeOf(place).platform;

/** Best first: bookings, then chats, then visits, then the newest. */
export const rankLinks = <T extends LinkNumbers & { createdAt?: string; sentAt?: string }>(cards: readonly T[]): T[] =>
  [...cards].sort(
    (a, b) =>
      b.bookings - a.bookings || b.chats - a.chats || b.visits - a.visits || Date.parse(b.createdAt ?? b.sentAt ?? "") - Date.parse(a.createdAt ?? a.sentAt ?? ""),
  );

/** The link with the most bookings in the period ("Top link"), or null when none booked. */
export const topLinkId = (cards: readonly (LinkNumbers & { id: string })[]): string | null => {
  const best = rankLinks(cards.map((card) => ({ ...card, createdAt: "" })))[0];
  return best && best.bookings > 0 ? best.id : null;
};

export type LinkBadge = "top" | "new" | "quiet";

const daysSince = (iso: string | null, now: number): number => (iso ? (now - Date.parse(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso)) / DAY_MS : Infinity);

/** A link's badges: Top link (most bookings), New (its first week), Quiet (no visit for two weeks). */
export const badgesOf = (card: MarketingLinkCard, topId: string | null, now: number): LinkBadge[] => {
  const badges: LinkBadge[] = [];
  if (card.id === topId) badges.push("top");
  const age = daysSince(card.createdAt, now);
  if (age < MARKETING_RULES.newDays) badges.push("new");
  else if (age >= MARKETING_RULES.quietDays && daysSince(card.lastVisit, now) >= MARKETING_RULES.quietDays) badges.push("quiet");
  return badges;
};

export type LinkTip = "notPosted" | "addCode" | "noChats" | "pasteCode";

/** One friendly tip when something's off, or null. */
export const tipOf = (card: Pick<MarketingLinkCard, "visits" | "chats" | "bookings" | "offerCode" | "createdAt" | "lastVisit">, now: number): LinkTip | null => {
  if (!card.lastVisit && card.visits === 0 && daysSince(card.createdAt, now) >= MARKETING_RULES.unpostedDays) return "notPosted";
  if (card.visits >= MARKETING_RULES.manyVisits && card.chats === 0) return card.offerCode ? "noChats" : "addCode";
  if (card.chats >= MARKETING_RULES.manyChats && card.bookings === 0) return "pasteCode";
  return null;
};

/** What a set of links brought together (₹ null when hidden). */
export const totalsOf = (cards: readonly LinkNumbers[]): Pick<LinkNumbers, "visits" | "chats" | "bookings" | "paise"> => ({
  visits: cards.reduce((sum, card) => sum + card.visits, 0),
  chats: cards.reduce((sum, card) => sum + card.chats, 0),
  bookings: cards.reduce((sum, card) => sum + card.bookings, 0),
  paise: cards.some((card) => card.paise === null) ? null : cards.reduce((sum, card) => sum + (card.paise ?? 0), 0),
});

export type OccasionGroup<T> = { key: string; label: string | null; cards: T[]; totals: ReturnType<typeof totalsOf> };

/**
 * Links grouped by occasion (the same word however it was typed), each group
 * with its totals; the best group first, links without one last.
 */
export const groupByOccasion = <T extends LinkNumbers & { occasion?: string | null; createdAt?: string; sentAt?: string }>(cards: readonly T[]): OccasionGroup<T>[] => {
  const groups = new Map<string, OccasionGroup<T>>();
  for (const card of cards) {
    const label = card.occasion?.trim() || null;
    const key = (label && cleanWord(label)) || "";
    const group = groups.get(key) ?? { key, label, cards: [], totals: totalsOf([]) };
    group.cards.push(card);
    groups.set(key, group);
  }
  const all = [...groups.values()].map((group) => ({ ...group, cards: rankLinks(group.cards), totals: totalsOf(group.cards) }));
  return all.sort((a, b) => Number(a.key === "") - Number(b.key === "") || b.totals.bookings - a.totals.bookings || b.totals.visits - a.totals.visits);
};

/** Occasions used so far, newest first (New link offers them again). */
export const occasionsOf = (cards: readonly Pick<MarketingLinkCard, "occasion" | "createdAt">[]): string[] => {
  const seen = new Map<string, string>();
  for (const card of [...cards].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const label = card.occasion?.trim();
    const key = label ? cleanWord(label) : null;
    if (label && key && !seen.has(key)) seen.set(key, label);
  }
  return [...seen.values()];
};

/** The mini funnel: visits as the whole bar, chats and bookings as parts of it (a sliver when there's any). */
export const funnelWidths = (numbers: Pick<LinkNumbers, "visits" | "chats" | "bookings">): { chats: number; bookings: number } => {
  const share = (value: number) => (numbers.visits <= 0 || value <= 0 ? 0 : Math.max(6, Math.min(100, Math.round((value / numbers.visits) * 100))));
  return { chats: share(numbers.chats), bookings: share(numbers.bookings) };
};

/** A card of either kind, as the page lists them. */
export type AnyCard = { kind: "link"; card: MarketingLinkCard } | { kind: "email"; card: EmailLinkCard };

/** The page a link opens, after the language. */
export const pagePath = (kind: LinkPageKind, service: string | null, tool: string | null): string => {
  if (kind === "services") return "/services/";
  if (kind === "service" && service) return `/services/${service}/`;
  if (kind === "tool" && tool) return `/${tool}/`;
  return "/";
};

/** What New link chose, as the link's fields: the place's tags (Other's source as typed), the page, and the occasion as a word. */
export const fieldsFor = (choice: {
  place: LinkPlaceKey;
  otherSource?: string;
  page: string;
  lang: Locale;
  name: string;
  occasion?: string;
  offerCode?: string | null;
}): LinkFields => {
  const place = placeOf(choice.place);
  const occasion = choice.occasion?.trim() || null;
  return {
    name: choice.name.trim(),
    place: place.key,
    source: place.source ?? cleanSource(choice.otherSource) ?? "other",
    medium: place.medium,
    content: place.content,
    occasion,
    campaign: occasion ? cleanWord(occasion) : null,
    page: choice.page,
    lang: choice.lang,
    offerCode: choice.offerCode || null,
  };
};

/** The name New link suggests: the place's, with the occasion ("Instagram story · Diwali 2026"). */
export const suggestedName = (placeName: string, occasion: string): string => (occasion.trim() ? `${placeName} · ${occasion.trim()}` : placeName);

/** The kind of page a saved link opens, and its consultation or tool (Edit starts from it). */
export const pageKindOf = (page: string): { kind: LinkPageKind; service: string | null; tool: string | null } => {
  if (page === "/services/") return { kind: "services", service: null, tool: null };
  const service = /^\/services\/([a-z0-9-]+)\/$/.exec(page)?.[1];
  if (service) return { kind: "service", service, tool: null };
  const tool = /^\/([a-z0-9-]+)\/$/.exec(page)?.[1];
  if (tool && (LINK_TOOLS as readonly string[]).includes(tool)) return { kind: "tool", service: null, tool };
  return { kind: "home", service: null, tool: null };
};

/** The story's chart: a bar a day, or a bar a week (from Monday) when the period is longer than 92 days. */
export const storyChart = (days: readonly { day: string; visits: number; chats: number }[]): { unit: "day" | "week"; rows: { bucket: string; values: number[] }[] } => {
  if (days.length <= 92) return { unit: "day", rows: days.map((day) => ({ bucket: day.day, values: [day.visits, day.chats] })) };
  const weeks = new Map<string, number[]>();
  for (const day of days) {
    const date = new Date(`${day.day}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const bucket = date.toISOString().slice(0, 10);
    const values = weeks.get(bucket) ?? [0, 0];
    values[0]! += day.visits;
    values[1]! += day.chats;
    weeks.set(bucket, values);
  }
  return { unit: "week", rows: [...weeks].map(([bucket, values]) => ({ bucket, values })) };
};

/** A page's name from its path ("/hi/services/career/" → the consultation's name; a free tool's name; the home page). */
export const pageNameOf = (
  path: string,
  names: { home: string; services: string; other: string; tools: Record<string, string> },
  serviceNames: Record<string, string>,
): string => {
  if (path === "other") return names.other;
  const rest = path.replace(/^\/(en|hi|mr)\//, "/");
  if (rest === "/") return names.home;
  if (rest === "/services/") return names.services;
  const slug = /^\/(?:services|book)\/([a-z0-9-]+)\/$/.exec(rest)?.[1];
  if (slug) return serviceNames[slug] ?? slug;
  const tool = /^\/([a-z0-9-]+)\/$/.exec(rest)?.[1];
  return (tool && names.tools[tool]) || rest;
};

/** "just now", "5 min ago", "3h ago", "2d ago". */
export const agoText = (at: string, now: number, words: { now: string; minutes: string; hours: string; days: string }): string => {
  const minutes = Math.max(0, Math.floor((now - Date.parse(at)) / 60_000));
  if (minutes < 1) return words.now;
  if (minutes < 60) return words.minutes.replace("{count}", String(minutes));
  if (minutes < 24 * 60) return words.hours.replace("{count}", String(Math.floor(minutes / 60)));
  return words.days.replace("{count}", String(Math.floor(minutes / (24 * 60))));
};

export type StoryStep = { key: "visits" | "looked" | "chats" | "bookings"; value: number; width: number; left: number };

/**
 * The story's funnel: visits, looked at consultations, chats, bookings, each
 * as a share of visits (a sliver when there's any), with how many stopped
 * there before the next step.
 */
export const storySteps = (totals: Pick<LinkNumbers, "visits" | "looked" | "chats" | "bookings">): StoryStep[] => {
  const keys = ["visits", "looked", "chats", "bookings"] as const;
  return keys.map((key, index) => {
    const value = totals[key];
    const after = index < keys.length - 1 ? totals[keys[index + 1]!] : null;
    const width = totals.visits > 0 && value > 0 ? Math.max(4, Math.min(100, Math.round((value / totals.visits) * 100))) : 0;
    return { key, value, width, left: after === null ? 0 : Math.max(0, value - after) };
  });
};
