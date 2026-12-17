import { Hono } from "hono";
import { checkBeacon, refOf } from "../../../../src/lib/insights/journey.ts";
import { deviceOf, isBot, visitLang } from "../../../../src/lib/insights/visits.ts";
import type { createDb } from "../supabase.ts";

type Db = ReturnType<typeof createDb>;

/** Where the visit is, as the website's Cloudflare Worker put it (`x-vl-geo`: URI-encoded JSON); never the address. */
export const geoFrom = (header: string | undefined): { city: string | null; region: string | null; country: string | null } => {
  const none = { city: null, region: null, country: null };
  if (!header) return none;
  try {
    const value = JSON.parse(decodeURIComponent(header)) as Record<string, unknown>;
    const text = (raw: unknown, max: number) => (typeof raw === "string" && raw.trim() ? raw.trim().slice(0, max) : null);
    const country = text(value.country, 2)?.toUpperCase() ?? null;
    return { city: text(value.city, 60), region: text(value.region, 60), country: country && /^[A-Z]{2}$/.test(country) ? country : null };
  } catch {
    return none;
  }
};

/**
 * `POST /api/e` (docs/dashboard/SKILL.md → Insights → Tracking): a page's
 * journey steps. The website sends them to `/e` on its own domain, where a
 * Cloudflare Worker drops robots, adds the city (`x-vl-geo`) and passes them
 * on with the browser's user agent but never the address. Checked here
 * (`checkBeacon`: IDs, our own pages, known steps), then kept with
 * `record_visit_events()`: the visit, its WhatsApp ref, device and language,
 * and its link's tags (source, medium, campaign, content, saved link). A
 * leave beacon (nothing new, the page hidden) only moves the visit's last
 * moment (`visit_left()`), so its last page gets a time, and drops them
 * from Live now; a ping (the tab open and showing, once a minute) only marks
 * the visit seen (`visit_seen()`).
 * Always answers 204: the page never waits on it or learns anything.
 */
export const eventRoutes = (db: Db, now: () => number = Date.now) => {
  const app = new Hono();

  app.post("/", async (c) => {
    try {
      const userAgent = c.req.header("user-agent") ?? "";
      if (isBot(userAgent)) return c.body(null, 204);
      const beacon = checkBeacon(JSON.parse((await c.req.text()).slice(0, 8000)));
      if (!beacon) return c.body(null, 204);
      // Left with nothing new: only when, for a visit already kept (`visit_left()`).
      if (beacon.leaving) {
        await db.rpc("visit_left", { p_visit: beacon.visit, p_visitor: beacon.visitor });
        return c.body(null, 204);
      }
      // A ping (the tab open and showing): only seen now (`visit_seen()`), for Live now.
      if (beacon.pinging) {
        await db.rpc("visit_seen", { p_visit: beacon.visit, p_visitor: beacon.visitor });
        return c.body(null, 204);
      }
      if (beacon.events.length === 0 && beacon.views === 0) return c.body(null, 204);
      const geo = geoFrom(c.req.header("x-vl-geo"));
      await db.rpc("record_visit_events", {
        p_visit: beacon.visit,
        p_visitor: beacon.visitor,
        p_ref: refOf(beacon.visitor),
        p_started: new Date(now() - beacon.ago).toISOString(),
        p_new: beacon.isNew,
        p_source: beacon.source,
        p_campaign: beacon.campaign,
        p_landing: beacon.landing,
        p_lang: visitLang(beacon.landing),
        p_device: deviceOf(userAgent),
        p_city: geo.city,
        p_region: geo.region,
        p_country: geo.country,
        p_views: beacon.views,
        p_steps: beacon.steps,
        p_events: beacon.events,
        p_medium: beacon.medium,
        p_content: beacon.content,
        p_link: beacon.link,
      });
    } catch (error) {
      console.error("journey not kept", error);
    }
    return c.body(null, 204);
  });

  return app;
};
