/**
 * A website visit's journey (docs/dashboard/SKILL.md → Insights → Tracking),
 * shared by the browser (which notes the steps, `tracker.ts`), the Cloudflare
 * Worker at `/e` and the backend (which checks and keeps them). Relative
 * imports only: the backend and the Worker bundle this file.
 *
 * A visitor is an anonymous random ID the browser makes and keeps (13 months
 * from their last visit); a visit is a new random ID after 30 quiet minutes.
 * No name, no IP address.
 */
import { cleanSource, cleanWord, visitPath } from "./visits.ts";

/** The journey's steps as bits (the same in SQL: `journey_steps()`; a test checks). */
export const JOURNEY_STEPS = {
  /** Pages viewed: the consultations list, a consultation, a booking page, a free tool. */
  consultations: 1,
  consultation: 2,
  book: 4,
  /** The booking page's steps: a time chosen, the details and contact steps done, the payment window opened, paid or failed. */
  time: 8,
  details: 16,
  contact: 32,
  pay: 64,
  paid: 128,
  failed: 256,
  /** A WhatsApp or phone link tapped. */
  whatsapp: 512,
  call: 1024,
  tool: 2048,
  /** An offer code typed, and whether it applied. */
  code: 4096,
  code_ok: 8192,
  code_bad: 16384,
  /** A plan's payment window opened. */
  plan: 32768,
  /** A booking sent (free, with a credit, or paid). */
  booked: 65536,
  /** A free tool gave its result, or its PDF was downloaded (the tool as the detail: `FREE_TOOLS`). */
  tool_used: 131072,
  pdf: 262144,
  /** A free tool's "Ask Siddhesh" nudge tapped (WhatsApp with the result written; the tool as the detail). */
  asked: 524288,
  /** The corner nudge card slid up, its Ask on WhatsApp was tapped, its Book was tapped (the tool as the detail; docs/sections/kundli-tool/SKILL.md → Nudges). */
  nudged: 1048576,
  nudge_ask: 2097152,
  nudge_book: 4194304,
} as const;

export type JourneyStep = keyof typeof JOURNEY_STEPS;

/** Steps the browser says; the others come from the pages viewed. */
export const SAID_STEPS = ["time", "details", "contact", "pay", "paid", "failed", "whatsapp", "call", "code", "code_ok", "code_bad", "plan", "booked", "tool_used", "pdf", "asked", "nudged", "nudge_ask", "nudge_book"] as const satisfies readonly JourneyStep[];
export type SaidStep = (typeof SAID_STEPS)[number];

/**
 * The free tools, as Insights names them (docs/dashboard/SKILL.md → Insights →
 * Free tools). Rashifal has no result or PDF: reading a sign's page is its
 * "used". The same in SQL: `tool_of_path()` (a test checks).
 */
export const FREE_TOOLS = ["kundli", "milan", "manglik", "panchang", "rashifal"] as const;
export type FreeTool = (typeof FREE_TOOLS)[number];

/** Steps kept only with a free tool as their detail. */
const TOOL_DETAIL_STEPS: ReadonlySet<string> = new Set(["tool_used", "pdf", "asked", "nudged", "nudge_ask", "nudge_book"]);

const TOOL_PAGES: Record<string, FreeTool> = { kundli: "kundli", "kundli-matching": "milan", "manglik-dosha": "manglik", panchang: "panchang", horoscope: "rashifal" };

/** The free tool a page belongs to, or null. */
export const toolOfPath = (path: string): FreeTool | null => {
  const page = /^\/(?:en|hi|mr)\/([a-z-]+)\//.exec(path)?.[1];
  return page ? (TOOL_PAGES[page] ?? null) : null;
};

/** A Rashifal sign's page as "period|rashi" ("weekly|mesh"), or null (the same in SQL: `rashi_of_path()`). */
export const rashiOfPath = (path: string): string | null => {
  const match = /^\/(?:en|hi|mr)\/horoscope\/(today|tomorrow|weekly|monthly)\/([a-z]+)\/$/.exec(path);
  return match ? `${match[1]}|${match[2]}` : null;
};

/** `[milliseconds since the visit started, a page view or a step, detail]`. */
export type JourneyEvent = [number, "view" | SaidStep, string?];

/** A visit ends after 30 quiet minutes; a visitor is forgotten after 13 months away. */
export const VISIT_IDLE_MS = 30 * 60_000;
export const VISITOR_KEPT_MS = 395 * 24 * 60 * 60_000;

/** What the browser sends to `/e` (as text, no CORS preflight). */
export type JourneyBeacon = {
  /** Visitor and visit IDs. */
  v: string;
  s: string;
  /** The visitor ID was made in this visit. */
  n?: 1;
  /** Milliseconds since the visit started, now. */
  a: number;
  src: string;
  /** The link's tags, when it had them: `utm_campaign`, `utm_medium` (or the one worked out), `utm_content`, `utm_id`. Pages from before these were sent leave them out. */
  cmp?: string;
  med?: string;
  cnt?: string;
  lnk?: string;
  /** The visit's first page. */
  land: string;
  e: JourneyEvent[];
  /** The page was hidden or left with nothing new to say: only when (`a`) moves the visit's last moment. */
  l?: 1;
  /** A ping: the tab is open and showing (Live now). Only marks the visit seen; never makes it longer. */
  p?: 1;
};

/** How often an open, showing tab pings (Live now: seen in the last 2 minutes). */
export const PING_MS = 60_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const DAY_MS = 24 * 60 * 60_000;
const MAX_EVENTS = 40;

/** The steps a page shows by being viewed. */
export const pageSteps = (path: string): number => {
  const rest = path.replace(/^\/(en|hi|mr)/, "");
  if (rest === "/services/") return JOURNEY_STEPS.consultations;
  if (/^\/services\/[a-z0-9-]+\/$/.test(rest)) return JOURNEY_STEPS.consultation;
  if (/^\/book\/[a-z0-9-]+\/$/.test(rest) && rest !== "/book/status/") return JOURNEY_STEPS.book;
  if (/^\/(kundli|kundli-matching|manglik-dosha|panchang|horoscope)\//.test(rest)) return JOURNEY_STEPS.tool;
  return 0;
};

/** The steps in a bit set, by name. */
export const stepsIn = (bits: number): JourneyStep[] => (Object.keys(JOURNEY_STEPS) as JourneyStep[]).filter((step) => (bits & JOURNEY_STEPS[step]) !== 0);

/** How many characters a website code has: 6 (30 bits, about a billion codes), so two visitors kept at the same time almost never share one. Codes made before 2026-12-18 had 4 (20 bits): the first 4 of today's. */
export const REF_LENGTH = 6;

/**
 * A visitor's website code, "VL-7K2QM8": the first 30 bits of their ID in
 * Crockford's base 32 (no I, L, O or U). The same in SQL: `website_code()`.
 * Its first 4 characters are the code a visitor had before 2026-12-18, so an
 * old code still finds them (`visit_by_ref()` matches it as a prefix).
 */
export const refOf = (visitor: string): string => {
  const bits = Math.floor((Number.parseInt(visitor.replace(/-/g, "").slice(0, 8), 16) || 0) / 4);
  let code = "";
  for (let shift = 5 * (REF_LENGTH - 1); shift >= 0; shift -= 5) code += CROCKFORD[Math.floor(bits / 2 ** shift) % 32];
  return `VL-${code}`;
};

/** A website code as text: "VL-" and 6 characters (or 4, an older one). */
export const REF_PATTERN = /^VL-(?:[0-9A-HJKMNP-TV-Z]{6}|[0-9A-HJKMNP-TV-Z]{4})$/;

/**
 * On a WhatsApp link that books (a consultation's Book button, the booking
 * page's, a plan's Enquire): its message ends with the visitor's website
 * code instead of just "Source: website" (`withWebsiteRef` in `tracker.ts`).
 */
export const BOOKING_CHAT = { "data-wa": "book" } as const;

/** A website code in pasted text ("…Website code: VL-7K2QM8", or an older "VL-7K2Q"; any case; O read as 0, I and L as 1); null when there's none. */
export const findRef = (text: string): string | null => {
  const match = /(?:^|[^A-Z0-9])VL[\s-]?([0-9A-Z]{6}|[0-9A-Z]{4})(?![A-Z0-9])/i.exec(text);
  if (!match?.[1]) return null;
  const code = match[1].toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1");
  return [...code].every((char) => CROCKFORD.includes(char)) ? `VL-${code}` : null;
};

/** A campaign name as stored (`utm_campaign`): like a source word, up to 60 characters. */
export const cleanCampaign = (raw: string | null | undefined): string | null => cleanWord(raw, 60);

/** A saved link's ID as stored (`utm_id`): like a source word, up to 40 characters. */
export const cleanLinkId = (raw: string | null | undefined): string | null => cleanWord(raw, 40);

/** A step's detail as kept: a consultation, tool, code or page, in plain characters. */
const cleanDetail = (raw: unknown): string | undefined => {
  if (typeof raw !== "string") return undefined;
  const detail = raw.trim().replace(/[^A-Za-z0-9._/:-]+/g, "").slice(0, 80);
  return detail || undefined;
};

/** A beacon as the backend keeps it. */
export type CheckedBeacon = {
  visitor: string;
  visit: string;
  isNew: boolean;
  /** Milliseconds since the visit started. */
  ago: number;
  source: string;
  campaign: string | null;
  medium: string | null;
  content: string | null;
  link: string | null;
  landing: string;
  views: number;
  steps: number;
  /** `[seconds since the start, step or "view", detail?]`. */
  events: [number, string, string?][];
  /** A leave beacon (`l`): no events, only when they left. */
  leaving: boolean;
  /** A ping (`p`): no events, the tab is open and showing. */
  pinging: boolean;
};

/**
 * Checks a beacon from the browser: IDs, our own pages only, known steps,
 * times inside the visit; at most 40 events. Null when it's not one.
 */
export const checkBeacon = (raw: unknown): CheckedBeacon | null => {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const visitor = typeof body.v === "string" ? body.v.toLowerCase() : "";
  const visit = typeof body.s === "string" ? body.s.toLowerCase() : "";
  if (!UUID.test(visitor) || !UUID.test(visit) || visitor === visit) return null;
  const ago = typeof body.a === "number" && Number.isFinite(body.a) ? Math.round(body.a) : -1;
  if (ago < 0 || ago > DAY_MS) return null;
  const landing = typeof body.land === "string" ? visitPath(body.land) : null;
  if (!landing || !Array.isArray(body.e)) return null;

  let steps = pageSteps(landing);
  let views = 0;
  const events: [number, string, string?][] = [];
  for (const item of body.e.slice(0, MAX_EVENTS)) {
    if (!Array.isArray(item)) continue;
    const [at, name, rawDetail] = item as unknown[];
    if (typeof at !== "number" || !Number.isFinite(at) || at < 0 || at > ago + 60_000) continue;
    const seconds = Math.round(at / 1000);
    if (name === "view") {
      const path = typeof rawDetail === "string" ? visitPath(rawDetail) : null;
      if (!path) continue;
      views += 1;
      steps |= pageSteps(path);
      events.push([seconds, "view", path]);
    } else if (typeof name === "string" && (SAID_STEPS as readonly string[]).includes(name)) {
      const detail = cleanDetail(rawDetail);
      // A tool's result, PDF or nudge says which tool; anything else isn't one.
      if (TOOL_DETAIL_STEPS.has(name) && !(FREE_TOOLS as readonly string[]).includes(detail ?? "")) continue;
      steps |= JOURNEY_STEPS[name as SaidStep];
      events.push(detail ? [seconds, name, detail] : [seconds, name]);
    }
  }
  return {
    visitor,
    visit,
    isNew: body.n === 1,
    ago,
    source: cleanSource(typeof body.src === "string" ? body.src : null) ?? "direct",
    campaign: cleanCampaign(typeof body.cmp === "string" ? body.cmp : null),
    medium: cleanWord(typeof body.med === "string" ? body.med : null),
    content: cleanWord(typeof body.cnt === "string" ? body.cnt : null),
    link: cleanLinkId(typeof body.lnk === "string" ? body.lnk : null),
    landing,
    views,
    steps,
    events,
    leaving: body.l === 1 && events.length === 0,
    pinging: body.p === 1 && body.l !== 1 && events.length === 0,
  };
};
