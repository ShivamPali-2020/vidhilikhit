import { getPublicEnv } from "@/config/env";
import { isTeamBrowser, meSnapshot, parseMe, sessionAccount, subscribeMe } from "@/lib/account/me";
import { fillTemplate } from "@/lib/format";
import { keepLinkedCode, savedCode } from "@/lib/offers/link-code";
import { getSupabase } from "@/lib/supabase/client";
import { BOOKING_CHAT, cleanCampaign, cleanLinkId, PING_MS, refOf, VISIT_IDLE_MS, VISITOR_KEPT_MS, type FreeTool, type JourneyBeacon, type JourneyEvent, type SaidStep } from "./journey";
import { arrival, cleanedAddress, cleanSource, cleanWord, JUMP_REFERRER_KEY, visitPath, type Arrival } from "./visits";

/**
 * The website's side of Insights' tracking (docs/dashboard/SKILL.md →
 * Insights → Tracking). The browser keeps an anonymous random visitor ID and
 * the current visit in `localStorage` (no cookie, no name), notes the pages
 * and steps of the journey, and sends them as text with `sendBeacon` to `/e`
 * on the site's own domain: when the page is hidden or left, on the next
 * page, or 10 seconds after a step; with nothing new when the page hides, a
 * leave beacon says only when (the last page's time). While the tab is open
 * and showing, a ping once a minute says they're still here (Live now); it
 * never makes the visit longer. The Cloudflare Worker there adds the
 * city and passes it on without the address. Never throws, never waits.
 * Siddhesh and his team (noted on this device when they sign in), test
 * browsers and browsers asking not to be tracked aren't counted.
 *
 * Where a visit came from is read once per page load from the link's tags
 * (`utm_*`, ad click IDs) and the referrer (`arrival` in `visits.ts`); the
 * tags are then taken out of the address bar. A link with different tags
 * starts a new visit at once (docs/dashboard/insights-tracking.md).
 *
 * A visit made while a client is signed in is linked to their account once
 * (`link_visit()`, which takes the account from the session; supabase-js is
 * loaded only for them). Signing out, or in as someone else, starts a new
 * visit, so a shared phone never mixes two people.
 */

const KEY = "vl-journey";
const FLUSH_AFTER_MS = 10_000;
/** A leave beacon isn't sent this soon after another beacon (hiding fires twice when a page is left). */
const LEAVE_GAP_MS = 5_000;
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
  /** The link's medium, campaign, content and saved link (`utm_id`), when it had them. */
  med: string | null;
  cmp: string | null;
  cnt: string | null;
  lnk: string | null;
  land: string;
  /** The signed-in account the visit is linked to (`link_visit()` answered), else null. */
  u: string | null;
};

let queue: JourneyEvent[] = [];
/** A `link_visit()` call under way. */
let linking = false;
let queued: Visit | null = null;
let timer: number | undefined;
/** When the last beacon went (ms). */
let sentAt = 0;
let started = false;
/** Where this page load came from: undefined until read, null once a visit has taken it (or it's none). */
let landed: Arrival | null | undefined;
/** The lines a WhatsApp message ends with (`ui.json` → `booking.whatsappRef` / `whatsappSource` / `whatsappCode`). */
let refLine = "Website code: {ref}";
let sourceLine = "Source: website";
let codeLine = "Offer code: {code}";

const skipped = (): boolean => {
  try {
    if (navigator.webdriver || navigator.doNotTrack === "1") return true;
    return parseMe(meSnapshot())?.staff === true || isTeamBrowser();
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
    return {
      v: value.v,
      s: value.s,
      start: value.start,
      at: value.at,
      isNew: value.isNew === true,
      src: cleanSource(value.src) ?? "direct",
      med: cleanWord(value.med),
      cmp: cleanCampaign(value.cmp),
      cnt: cleanWord(value.cnt),
      lnk: cleanLinkId(value.lnk),
      land: value.land,
      u: typeof value.u === "string" && UUID.test(value.u) ? value.u : null,
    };
  } catch {
    return null;
  }
};

/**
 * Reads where this page load came from (once): the link's tags and the
 * referrer, or the site the home address's jump kept (`JUMP_REFERRER_KEY`:
 * this page's referrer is then our own home page). Then takes the tags out
 * of the address bar, counted or not, so a copied address doesn't pass them
 * on. First asked by the first page view (once the page is idle, after
 * Next.js's router has started), or a tap before it.
 */
const readLanding = (): void => {
  if (landed !== undefined || typeof window === "undefined") return;
  landed = null;
  try {
    let referrer = document.referrer;
    try {
      const jumped = window.sessionStorage.getItem(JUMP_REFERRER_KEY);
      if (jumped !== null) {
        window.sessionStorage.removeItem(JUMP_REFERRER_KEY);
        const own = !referrer || new URL(referrer).host === window.location.host;
        if (own) referrer = jumped;
      }
    } catch {
      // Storage blocked: the referrer as it is.
    }
    const { pathname, search, hash, host } = window.location;
    landed = arrival(search, referrer, host);
    const cleaned = cleanedAddress(pathname, search, hash);
    // Null state, as Next.js asks: its router copies its own state over and keeps the new address.
    if (cleaned) window.history.replaceState(null, "", cleaned);
  } catch {
    // Counting never gets in the way.
  }
};

/** Where this page load came from, for the first visit decision only (later ones in this tab get nothing). */
const takeLanding = (): Arrival | null => {
  readLanding();
  const came = landed ?? null;
  landed = null;
  return came;
};

/**
 * The visit now, marked active: a new visit after 30 quiet minutes, or at
 * once when a link with different tags arrives (another source, campaign or
 * saved link); a new visitor ID after 13 months away. Null when this browser
 * isn't counted (or has no storage).
 */
const current = (): Visit | null => {
  if (typeof window === "undefined" || skipped()) return null;
  try {
    const now = Date.now();
    let visit = read();
    if (visit && now - visit.at > VISITOR_KEPT_MS) visit = null;
    const came = takeLanding();
    const idle = !visit || now - visit.at > VISIT_IDLE_MS || now < visit.at - VISIT_IDLE_MS;
    const switched = Boolean(visit && came?.tagged && (came.source !== visit.src || came.campaign !== visit.cmp || came.link !== visit.lnk));
    // Signed out, or in as someone else: the linked visit stays theirs, and a new one starts.
    const someoneElse = Boolean(visit?.u && visit.u !== sessionAccount());
    if (!visit || idle || switched || someoneElse) {
      flush();
      visit = {
        v: visit?.v ?? newId(),
        s: newId(),
        start: now,
        at: now,
        isNew: !visit,
        // Our own site sending them (a tab left open): where the last visit came from.
        src: came?.source ?? visit?.src ?? "direct",
        med: came ? came.medium : (visit?.med ?? null),
        cmp: came?.campaign ?? null,
        cnt: came?.content ?? null,
        lnk: came?.link ?? null,
        land: visitPath(window.location.pathname) ?? `/${document.documentElement.lang || "en"}/`,
        u: null,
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

const send = (body: JourneyBeacon): void => {
  sentAt = Date.now();
  const blob = new Blob([JSON.stringify(body)], { type: "text/plain" });
  if (navigator.sendBeacon?.(endpoint(), blob)) return;
  void fetch(endpoint(), { method: "POST", body: blob, keepalive: true }).catch(() => undefined);
};

/** The beacon's fields about the visit itself. */
const visitFields = (visit: Visit) => ({
  v: visit.v,
  s: visit.s,
  ...(visit.isNew ? { n: 1 as const } : {}),
  a: Math.max(0, Date.now() - visit.start),
  src: visit.src,
  ...(visit.cmp ? { cmp: visit.cmp } : {}),
  ...(visit.med ? { med: visit.med } : {}),
  ...(visit.cnt ? { cnt: visit.cnt } : {}),
  ...(visit.lnk ? { lnk: visit.lnk } : {}),
  land: visit.land,
});

/**
 * The page is hidden or left: what's noted goes, else a leave beacon saying
 * only when (`l`), so the last page of a visit gets a time. Not for a visit
 * already over (30 quiet minutes), nor just after another beacon. It doesn't
 * make the visit last longer for the next page: only pages and steps do.
 */
export const leave = (): void => {
  if (queued && queue.length > 0) {
    flush();
    return;
  }
  try {
    if (skipped() || Date.now() - sentAt < LEAVE_GAP_MS) return;
    const visit = read();
    if (!visit || Date.now() - visit.at > VISIT_IDLE_MS) return;
    send({ ...visitFields(visit), e: [], l: 1 });
  } catch {
    // Counting never gets in the way.
  }
};

/**
 * Live now: the tab is open and showing, so say they're still here (`p`).
 * Once a minute (`PING_MS`), skipped while another beacon went in the last
 * 50 seconds (that one said so already); `soon` (the tab showing again)
 * only waits 5 seconds. Never for a hidden tab, a visit already over (30
 * quiet minutes: pings don't keep it going), or a browser that isn't
 * counted; it doesn't mark the visit active.
 */
export const ping = (soon = false): void => {
  try {
    if (skipped() || document.visibilityState === "hidden") return;
    if (Date.now() - sentAt < (soon ? LEAVE_GAP_MS : PING_MS - 10_000)) return;
    const visit = read();
    if (!visit || Date.now() - visit.at > VISIT_IDLE_MS) return;
    send({ ...visitFields(visit), e: [], p: 1 });
  } catch {
    // Counting never gets in the way.
  }
};

/** Sends what's been noted for the visit (one beacon). */
export const flush = (): void => {
  window.clearTimeout(timer);
  timer = undefined;
  if (!queued || queue.length === 0) return;
  const visit = queued;
  const events = queue;
  queue = [];
  try {
    send({ ...visitFields(visit), e: events });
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

/** A free tool gave its result (`used`) or its PDF was downloaded (`pdf`). Never what was typed: only which tool. */
export const trackTool = (tool: FreeTool, what: "used" | "pdf"): void => note(what === "pdf" ? "pdf" : "tool_used", tool);

/** The corner nudge card slid up (`nudged`), or its Ask (`nudge_ask`, also `asked`) or Book (`nudge_book`) was tapped: only which tool, sent at once. */
export const trackNudge = (tool: FreeTool, what: "seen" | "ask" | "book"): void => {
  if (what === "ask") note("asked", tool);
  note(what === "seen" ? "nudged" : what === "ask" ? "nudge_ask" : "nudge_book", tool);
  flush();
};

/** A free tool's "Ask Siddhesh" nudge tapped (it opens WhatsApp): only which tool, sent at once. */
export const trackAsk = (tool: FreeTool): void => {
  note("asked", tool);
  flush();
};

/** A page viewed: the last page's steps go first (one beacon per page). */
export const trackView = (pathname: string): void => {
  readLanding();
  const path = visitPath(pathname);
  if (!path) return;
  flush();
  note("view", path);
  void linkAccount();
};

/**
 * Links the visit to the signed-in client's account, once a visit
 * (`link_visit()`: the database takes the account from the session and
 * never links staff). Nothing for visitors who aren't signed in, so only
 * signed-in clients load supabase-js. Asked again on the next page if the
 * call failed. Resolves when done; never throws.
 */
export const linkAccount = async (): Promise<void> => {
  if (linking || typeof window === "undefined" || skipped()) return;
  const visit = read();
  const account = sessionAccount();
  if (!visit || !account || visit.u === account || Date.now() - visit.at > VISIT_IDLE_MS) return;
  linking = true;
  try {
    const { error } = await (await getSupabase()).rpc("link_visit", { p_visit: visit.s });
    const now = read();
    if (!error && now?.s === visit.s) window.localStorage.setItem(KEY, JSON.stringify({ ...now, u: account }));
  } catch {
    // Counting never gets in the way.
  } finally {
    linking = false;
  }
};

/** What a booking or plan order made now sends with it: the visit and where it came from (nothing when not counted). */
export const journeyFields = (): { visitor?: string; visit?: string; source?: string } => {
  const visit = current();
  return visit ? { visitor: visit.v, visit: visit.s, source: visit.src } : {};
};

/** This visitor's website code ("VL-7K2QM8"), or null when not counted. */
export const websiteRef = (): string | null => {
  const visit = current();
  return visit ? refOf(visit.v) : null;
};

const WHATSAPP = /^https:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//;

/**
 * A WhatsApp link with a line at the end of its message: for a booking chat
 * (`booking`), the visitor's website code ("Website code: VL-7K2QM8"),
 * so the team can link the booking made in that chat to their visits; for
 * any other chat, or a browser that isn't counted, just "Source: website".
 * A booking chat also says the offer code the visit's link brought
 * ("Offer code: DIWALI", the line above), since booking on WhatsApp has no
 * pay step to fill it in. Unchanged when the message has its last line already.
 */
export const withWebsiteRef = (href: string, booking = false): string => {
  if (!WHATSAPP.test(href)) return href;
  try {
    const url = new URL(href);
    const text = url.searchParams.get("text") ?? "";
    if (/\bVL-(?:[0-9A-Z]{6}|[0-9A-Z]{4})\b/.test(text) || text.includes(sourceLine)) return href;
    const ref = booking ? websiteRef() : null;
    const code = booking ? savedCode() : null;
    const lines = [...(code ? [fillTemplate(codeLine, { code })] : []), ref ? fillTemplate(refLine, { ref }) : sourceLine].join("\n");
    const params = [...url.searchParams.entries()].filter(([key]) => key !== "text");
    params.push(["text", text ? `${text}\n\n${lines}` : lines]);
    return `${url.origin}${url.pathname}?${params.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("&")}`;
  } catch {
    return href;
  }
};

/**
 * Starts the tracking once (the website's layout): keeps an offer code the link brought,
 * notes WhatsApp and phone links tapped anywhere (WhatsApp's get their last
 * lines first: the website code and offer code on links marked
 * `BOOKING_CHAT`, else "Source: website"), and sends what's noted when the
 * page is hidden or left. `words` are those lines' words.
 */
export const startJourney = (words: { ref: string; source: string; code: string }): void => {
  refLine = words.ref || refLine;
  sourceLine = words.source || sourceLine;
  codeLine = words.code || codeLine;
  if (started || typeof window === "undefined") return;
  started = true;
  keepLinkedCode();
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const page = visitPath(window.location.pathname) ?? undefined;
      if (WHATSAPP.test(target.href)) {
        target.href = withWebsiteRef(target.href, target.dataset.wa === BOOKING_CHAT["data-wa"]);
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
    if (document.visibilityState === "hidden") leave();
    else ping(true);
  });
  window.addEventListener("pagehide", leave);
  window.setInterval(() => ping(), PING_MS);
  // Signing in on this page (a booking page, saving a kundli) links the visit at once.
  subscribeMe(() => void linkAccount());
};
