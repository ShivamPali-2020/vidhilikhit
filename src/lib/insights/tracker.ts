import { getPublicEnv } from "@/config/env";
import { meSnapshot, parseMe } from "@/lib/account/me";
import { fillTemplate } from "@/lib/format";
import { cleanCampaign, refOf, VISIT_IDLE_MS, VISITOR_KEPT_MS, type JourneyBeacon, type JourneyEvent, type SaidStep } from "./journey";
import { cleanSource, trafficSource, visitPath } from "./visits";

/**
 * The website's side of Insights' tracking (docs/dashboard/SKILL.md →
 * Insights → Tracking). The browser keeps an anonymous random visitor ID and
 * the current visit in `localStorage` (no cookie, no name), notes the pages
 * and steps of the journey, and sends them as text with `sendBeacon` to `/e`
 * on the site's own domain: when the page is hidden or left, on the next
 * page, or 10 seconds after a step. The Cloudflare Worker there adds the
 * city and passes it on without the address. Never throws, never waits.
 * Siddhesh and his team (noted on this device when they sign in), test
 * browsers and browsers asking not to be tracked aren't counted.
 */

const KEY = "vl-journey";
const FLUSH_AFTER_MS = 10_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Visit = {
  /** Visitor and visit IDs. */
  v: string;
  s: string;
  /** When the visit started, and when it was last active (ms). */
  start: number;
  at: number;
  /** The visitor ID was made in this visit. */
  isNew: boolean;
  src: string;
  cmp: string | null;
  land: string;
};

let queue: JourneyEvent[] = [];
let queued: Visit | null = null;
let timer: number | undefined;
let started = false;
let refLine = "Ref {ref}";

const skipped = (): boolean => {
  try {
    if (navigator.webdriver || navigator.doNotTrack === "1") return true;
    return parseMe(meSnapshot())?.staff === true;
  } catch {
    return true;
  }
};

const newId = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const read = (): Visit | null => {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Visit> | null;
    if (!value || typeof value.v !== "string" || !UUID.test(value.v) || typeof value.s !== "string" || !UUID.test(value.s)) return null;
    if (typeof value.start !== "number" || typeof value.at !== "number" || typeof value.land !== "string") return null;
    return { v: value.v, s: value.s, start: value.start, at: value.at, isNew: value.isNew === true, src: cleanSource(value.src) ?? "direct", cmp: cleanCampaign(value.cmp), land: value.land };
  } catch {
    return null;
  }
};

/**
 * The visit now, marked active: a new visit after 30 quiet minutes (with where
 * it came from), a new visitor ID after 13 months away. Null when this browser
 * isn't counted (or has no storage).
 */
const current = (): Visit | null => {
  if (typeof window === "undefined" || skipped()) return null;
  try {
    const now = Date.now();
    let visit = read();
    if (visit && now - visit.at > VISITOR_KEPT_MS) visit = null;
    if (!visit || now - visit.at > VISIT_IDLE_MS || now < visit.at - VISIT_IDLE_MS) {
      flush();
      const params = new URLSearchParams(window.location.search);
      visit = {
        v: visit?.v ?? newId(),
        s: newId(),
        start: now,
        at: now,
        isNew: !visit,
        // Our own site sending them (a tab left open): where the last visit came from.
        src: trafficSource(window.location.search, document.referrer, window.location.host) ?? visit?.src ?? "direct",
        cmp: cleanCampaign(params.get("utm_campaign")),
        land: visitPath(window.location.pathname) ?? `/${document.documentElement.lang || "en"}/`,
      };
    }
    visit.at = now;
    window.localStorage.setItem(KEY, JSON.stringify(visit));
    return visit;
  } catch {
    return null;
  }
};

const endpoint = (): string => (process.env.NODE_ENV === "development" ? `${getPublicEnv().apiUrl}/e` : "/e");

/** Sends what's been noted for the visit (one beacon). */
export const flush = (): void => {
  window.clearTimeout(timer);
  timer = undefined;
  if (!queued || queue.length === 0) return;
  const visit = queued;
  const events = queue;
  queue = [];
  try {
    const body: JourneyBeacon = {
      v: visit.v,
      s: visit.s,
      ...(visit.isNew ? { n: 1 as const } : {}),
      a: Math.max(0, Date.now() - visit.start),
      src: visit.src,
      ...(visit.cmp ? { cmp: visit.cmp } : {}),
      land: visit.land,
      e: events,
    };
    const blob = new Blob([JSON.stringify(body)], { type: "text/plain" });
    if (navigator.sendBeacon?.(endpoint(), blob)) return;
    void fetch(endpoint(), { method: "POST", body: blob, keepalive: true }).catch(() => undefined);
  } catch {
    // Counting never gets in the way.
  }
};

const note = (name: JourneyEvent[1], detail?: string): void => {
  const visit = current();
  if (!visit) return;
  if (queued && queued.s !== visit.s) flush();
  queued = visit;
  // The same step twice in a row (a time chosen again) is noted once.
  const last = queue.at(-1);
  if (name !== "view" && last?.[1] === name && last[2] === detail) return;
  queue.push(detail ? [Date.now() - visit.start, name, detail.slice(0, 80)] : [Date.now() - visit.start, name]);
  if (queue.length >= 20) flush();
  else if (timer === undefined) timer = window.setTimeout(flush, FLUSH_AFTER_MS);
};

/** A step of the journey (a time chosen, the payment window opened, a code tried…), with what it was about. */
export const track = (step: SaidStep, detail?: string): void => note(step, detail);

/** A page viewed: the last page's steps go first (one beacon per page). */
export const trackView = (pathname: string): void => {
  const path = visitPath(pathname);
  if (!path) return;
  flush();
  note("view", path);
};

/** What a booking or plan order made now sends with it: the visit and where it came from (nothing when not counted). */
export const journeyFields = (): { visitor?: string; visit?: string; source?: string } => {
  const visit = current();
  return visit ? { visitor: visit.v, visit: visit.s, source: visit.src } : {};
};

/** This visitor's WhatsApp ref ("VL-7K2Q"), or null when not counted. */
export const websiteRef = (): string | null => {
  const visit = current();
  return visit ? refOf(visit.v) : null;
};

const WHATSAPP = /^https:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//;

/**
 * A WhatsApp link with "Ref VL-7K2Q" at the end of its message, so the team
 * can link a booking made in that chat to this visitor's visits. Unchanged
 * when this browser isn't counted, or the message has a ref already.
 */
export const withWebsiteRef = (href: string): string => {
  if (!WHATSAPP.test(href)) return href;
  const ref = websiteRef();
  if (!ref) return href;
  try {
    const url = new URL(href);
    const text = url.searchParams.get("text") ?? "";
    if (/\bVL-[0-9A-Z]{4}\b/.test(text)) return href;
    const line = fillTemplate(refLine, { ref });
    const params = [...url.searchParams.entries()].filter(([key]) => key !== "text");
    params.push(["text", text ? `${text}\n\n${line}` : line]);
    return `${url.origin}${url.pathname}?${params.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("&")}`;
  } catch {
    return href;
  }
};

/**
 * Starts the tracking once (the website's layout): WhatsApp and phone links
 * tapped anywhere are noted (WhatsApp's get the ref first), and what's noted
 * is sent when the page is hidden or left. `line` is the ref's words ("Ref {ref}").
 */
export const startJourney = (line: string): void => {
  refLine = line || refLine;
  if (started || typeof window === "undefined") return;
  started = true;
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const page = visitPath(window.location.pathname) ?? undefined;
      if (WHATSAPP.test(target.href)) {
        target.href = withWebsiteRef(target.href);
        track("whatsapp", page);
        flush();
      } else if (target.href.startsWith("tel:")) {
        track("call", page);
        flush();
      }
    },
    { capture: true },
  );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
};
