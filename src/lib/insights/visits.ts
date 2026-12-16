/**
 * Where a website visit came from, its page, device and language
 * (docs/dashboard/SKILL.md → Insights → Tracking), shared by the browser,
 * the Cloudflare Worker at `/e` and the backend. The journey's steps are in
 * `journey.ts`. Relative imports only: the backend and the Worker bundle this file.
 */

const LANGS = ["en", "hi", "mr"] as const;
const PATH = /^\/(en|hi|mr)(\/[a-z0-9-]{1,60}){0,4}\/$/;
const SOURCE = /^[a-z0-9][a-z0-9._-]{0,39}$/;

/** A page's path as counted: our own pages only (language first), no query or hash, ending in "/"; null otherwise. */
export const visitPath = (raw: string): string | null => {
  const bare = (raw.split(/[?#]/)[0] ?? "").toLowerCase();
  const path = bare.endsWith("/") ? bare : `${bare}/`;
  return path.length <= 100 && PATH.test(path) ? path : null;
};

/** The page's language (from its path). */
export const visitLang = (path: string): (typeof LANGS)[number] => LANGS.find((lang) => path.startsWith(`/${lang}/`)) ?? "en";

/**
 * A tag's word as stored (`utm_campaign`, `utm_medium`, `utm_content`,
 * `utm_id`): lowercase letters, digits, dot, dash and underscore, at most
 * `max` characters ("Diwali Sale 2026!" → "diwali-sale-2026"); null when
 * nothing's left.
 */
export const cleanWord = (raw: string | null | undefined, max = 60): string | null => {
  const word = (raw ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .slice(0, max)
    .replace(/[-.]+$/, "");
  return word && /^[a-z0-9][a-z0-9._-]*$/.test(word) ? word : null;
};

/** Common short names, merged into one word (only when they're the whole word). */
const SHORT_NAMES: ReadonlyMap<string, string> = new Map([
  ["ig", "instagram"],
  ["insta", "instagram"],
  ["fb", "facebook"],
  ["yt", "youtube"],
  ["wa", "whatsapp"],
  ["gmb", "google-business"],
  ["gbp", "google-business"],
  ["mail", "email"],
  ["newsletter", "email"],
]);

/**
 * A source word as stored: lowercase letters, digits, dot, dash and
 * underscore, up to 40 characters, with common short names merged (`ig` and
 * `insta` are `instagram`); null when nothing's left.
 */
export const cleanSource = (raw: string | null | undefined): string | null => {
  const word = cleanWord(raw, 40);
  if (!word || !SOURCE.test(word)) return null;
  return SHORT_NAMES.get(word) ?? word;
};

/** Well-known sites by the start of their host (after "www.", "m.", "l.", "lm."). */
const KNOWN: readonly [RegExp, string][] = [
  [/^(google\.|news\.google\.)/, "google"],
  [/^(bing\.com|duckduckgo\.com|search\.yahoo\.|yandex\.|ecosia\.org)/, "search"],
  [/^(instagram\.com)/, "instagram"],
  [/^(facebook\.com|fb\.com|fb\.me)/, "facebook"],
  [/^(youtube\.com|youtu\.be)/, "youtube"],
  [/^(wa\.me|whatsapp\.com|web\.whatsapp\.com|api\.whatsapp\.com)/, "whatsapp"],
  [/^(t\.co|x\.com|twitter\.com)/, "x"],
  [/^(linkedin\.com|lnkd\.in)/, "linkedin"],
  [/^(pinterest\.|pin\.it)/, "pinterest"],
  [/^(t\.me|telegram\.)/, "telegram"],
  [/^(chatgpt\.com|chat\.openai\.com|perplexity\.ai|gemini\.google\.com|claude\.ai|copilot\.microsoft\.com)/, "ai"],
];

/** What kind of link a source is, when the link doesn't say (`utm_medium`). */
const MEDIUM_OF: ReadonlyMap<string, string> = new Map([
  ["google", "search"],
  ["search", "search"],
  ...["instagram", "facebook", "youtube", "whatsapp", "x", "linkedin", "pinterest", "telegram", "meta"].map((source): [string, string] => [source, "social"]),
  ["ai", "ai"],
  ["email", "email"],
  ["google-business", "listing"],
  ["qr", "print"],
]);

/** Google's ad click IDs (a paid click), and Meta's (added to every link out of Facebook and Instagram). */
const GOOGLE_CLICK = ["gclid", "gbraid", "wbraid"] as const;
const META_CLICK = "fbclid";

/** The words read from a link (and taken out of the address bar afterwards): every `utm_*` and the ad click IDs. */
export const isTrackingParam = (name: string): boolean => name.startsWith("utm_") || name === META_CLICK || (GOOGLE_CLICK as readonly string[]).includes(name);

/**
 * The site a referrer names: its source word (well-known sites by name), null
 * for our own site, undefined when there's none (or it can't be read).
 */
const siteOf = (referrer: string, ownHost: string): string | null | undefined => {
  if (!referrer) return undefined;
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  if (host === ownHost.toLowerCase().replace(/:\d+$/, "")) return null;
  const bare = host.replace(/^(www|m|l|lm|mobile)\./, "");
  return KNOWN.find(([pattern]) => pattern.test(bare))?.[1] ?? cleanSource(bare.replace(/\.(com|in|org|net|co\.in)$/, "")) ?? undefined;
};

/** Where a visit came from, read from its first page's link and referrer. */
export type Arrival = {
  /** `utm_source`, else the site that sent them, else an ad click ID's (`google`, `meta`), else `direct`. */
  source: string;
  /** `utm_medium`, else worked out from the source (search, social, ai, email, listing, print, paid, referral); null for direct. */
  medium: string | null;
  campaign: string | null;
  content: string | null;
  /** `utm_id`: a saved link on the dashboard's Marketing page (or an email campaign's). */
  link: string | null;
  /** The link carried tags or an ad click ID (a new one starts a new visit at once). */
  tagged: boolean;
};

/**
 * Where a visitor came from, worked out in the browser from the page's link
 * (`search`) and the site that sent them (`referrer`): `utm_source` first
 * (with `utm_medium`, `utm_campaign`, `utm_content`, `utm_id`), else the
 * site (named when well known), else an ad click ID, else `direct`. Our own
 * site sending them, with nothing in the link, gives null: not a new arrival.
 */
export const arrival = (search: string, referrer: string, ownHost: string): Arrival | null => {
  const params = new URLSearchParams(search);
  const utmSource = cleanSource(params.get("utm_source"));
  const utmMedium = cleanWord(params.get("utm_medium"));
  const campaign = cleanWord(params.get("utm_campaign"));
  const content = cleanWord(params.get("utm_content"));
  const link = cleanWord(params.get("utm_id"), 40);
  const paidClick = GOOGLE_CLICK.some((name) => params.has(name));
  const click = paidClick ? "google" : params.has(META_CLICK) ? "meta" : null;
  const tagged = Boolean(utmSource || utmMedium || campaign || content || link || click);
  const site = siteOf(referrer, ownHost);
  if (site === null && !tagged) return null;
  const source = utmSource ?? site ?? click ?? "direct";
  const medium = utmMedium ?? (paidClick ? "paid" : (MEDIUM_OF.get(source) ?? (!utmSource && site ? "referral" : null)));
  return { source, medium, campaign, content, link, tagged };
};

/** Just the source (`arrival`'s), or null when our own site sent them. */
export const trafficSource = (search: string, referrer: string, ownHost: string): string | null => arrival(search, referrer, ownHost)?.source ?? null;

/**
 * The page's address without what `arrival` read (`utm_*`, ad click IDs),
 * so a copied address doesn't pass the visitor's source on; everything else
 * (an offer `?code=`, the hash) stays. Null when there was nothing to take out.
 */
export const cleanedAddress = (pathname: string, search: string, hash: string): string | null => {
  const params = new URLSearchParams(search);
  const kept = [...params.entries()].filter(([name]) => !isTrackingParam(name));
  if (kept.length === [...params.keys()].length) return null;
  const query = new URLSearchParams(kept).toString();
  return `${pathname}${query ? `?${query}` : ""}${hash}`;
};

/**
 * The home address (`/`) picks a language and jumps to it
 * (`app/(language-redirect)/layout.tsx`), keeping the link's words; the site
 * that sent them is kept for the next page under this `sessionStorage` key
 * ("" when none), since that page's referrer is our own home page.
 */
export const JUMP_REFERRER_KEY = "vl-jump-referrer";

/** Phone, tablet or computer, from the browser's user agent. */
export const deviceOf = (userAgent: string): "mobile" | "tablet" | "desktop" => {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|windows phone/.test(ua)) return "mobile";
  return "desktop";
};

/**
 * Robots, link previews and tools aren't visitors. (WhatsApp's and Instagram's
 * own browsers are people: their link previews never run the page's script.)
 */
export const isBot = (userAgent: string): boolean =>
  !userAgent.trim() || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|curl|wget|python|axios|node-fetch|go-http|java\/|pingdom|uptime|monitor/i.test(userAgent);
