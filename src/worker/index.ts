import { isBot } from "../lib/insights/visits.ts";

/**
 * The website's Cloudflare Worker (docs/deployment/SKILL.md, docs/dashboard/SKILL.md → Insights → Tracking).
 * The site itself is static files that Cloudflare serves without running
 * this; only `/e` comes here (`run_worker_first` in wrangler.jsonc): the
 * journey beacons. Robots (by their user agent, or coming from a data
 * centre's network) are dropped; the rest go on to the backend (`EVENTS_URL`)
 * with the browser's user agent and the city Cloudflare saw, but never the
 * visitor's address. Answers 204 at once and passes the beacon on afterwards.
 */

type Env = {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  /** The backend's `/api/e` for this environment. */
  EVENTS_URL: string;
};

/** What Cloudflare tells about where a request came from (`request.cf`). */
type CloudflareInfo = { city?: string; region?: string; country?: string; asOrganization?: string };

type Context = { waitUntil: (promise: Promise<unknown>) => void };

/**
 * Networks of data centres and clouds: people browse from homes and phones,
 * robots from these. Not Cloudflare or Akamai: people come through them too
 * (the 1.1.1.1 app, iCloud Private Relay).
 */
const DATA_CENTRE = /amazon|aws|google cloud|microsoft|azure|digitalocean|linode|hetzner|ovh|contabo|vultr|oracle|alibaba|tencent|scaleway|leaseweb|choopa|m247|datacamp|hostinger/i;

const MAX_BYTES = 8_000;

/** Whether a beacon goes on to the backend, and the headers it goes with. Exported for the tests. */
export const forwardOf = (request: Request): { headers: Record<string, string> } | null => {
  const userAgent = request.headers.get("user-agent") ?? "";
  const cf = (request as Request & { cf?: CloudflareInfo }).cf ?? {};
  if (isBot(userAgent) || (cf.asOrganization && DATA_CENTRE.test(cf.asOrganization))) return null;
  const geo = { city: cf.city ?? null, region: cf.region ?? null, country: cf.country ?? null };
  return { headers: { "content-type": "text/plain", "user-agent": userAgent, "x-vl-geo": encodeURIComponent(JSON.stringify(geo)) } };
};

const worker = {
  async fetch(request: Request, env: Env, context: Context): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/e") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
    const forward = forwardOf(request);
    const body = (await request.text()).slice(0, MAX_BYTES);
    if (forward && body && env.EVENTS_URL) {
      context.waitUntil(fetch(env.EVENTS_URL, { method: "POST", headers: forward.headers, body }).catch(() => undefined));
    }
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  },
};

export default worker;
