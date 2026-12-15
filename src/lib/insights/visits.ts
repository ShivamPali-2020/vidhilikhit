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

/** A source word as stored: lowercase letters, digits, dot, dash and underscore; null when nothing's left. */
export const cleanSource = (raw: string | null | undefined): string | null => {
  const word = (raw ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .slice(0, 40)
    .replace(/[-.]+$/, "");
  return SOURCE.test(word) ? word : null;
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

/**
 * Where a visitor came from, worked out at the start of each visit in the browser:
 * `utm_source` when the link carried one (e.g. `?utm_source=insta`), else the
 * site that sent them (named when well known), else `direct`. Our own site
 * sending them gives null (not a new arrival).
 */
export const trafficSource = (search: string, referrer: string, ownHost: string): string | null => {
  const utm = cleanSource(new URLSearchParams(search).get("utm_source"));
  if (utm) return utm;
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "direct";
  }
  if (host === ownHost.toLowerCase()) return null;
  const bare = host.replace(/^(www|m|l|lm|mobile)\./, "");
  return KNOWN.find(([pattern]) => pattern.test(bare))?.[1] ?? cleanSource(bare.replace(/\.(com|in|org|net|co\.in)$/, ""));
};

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
