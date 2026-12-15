import { Hono } from "hono";
import { cleanSource, deviceOf, isBot, pageSteps, visitLang, visitPath } from "../../../../src/lib/insights/visits.ts";
import type { createDb } from "../supabase.ts";

type Db = ReturnType<typeof createDb>;

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** The visitor's address as the edge saw it (the first in `X-Forwarded-For`); never stored. */
export const clientAddress = (header: (name: string) => string | undefined): string =>
  (header("cf-connecting-ip") ?? header("x-forwarded-for")?.split(",")[0] ?? header("x-real-ip") ?? "").trim();

/**
 * `POST /api/visit` (docs/dashboard/SKILL.md → Insights → Website): the
 * website's visitor counter. The browser sends the page and where the visitor
 * came from (`{ path, source }`, as text so no CORS preflight is needed); the
 * backend makes a one-way hash of the visitor's address and browser with
 * today's secret (`visitor_salt()`, a new one each India day, deleted after)
 * and counts it (`record_visit()`). The address never leaves this function.
 * Robots, link previews and anything that isn't one of our pages are
 * skipped. Always answers 204: the page never waits on it or learns anything.
 */
export const visitRoutes = (db: Db, now: () => number = Date.now) => {
  const app = new Hono();
  let salt: { day: string; salt: string } | null = null;
  const today = () => new Date(now() + 330 * 60_000).toISOString().slice(0, 10);

  app.post("/", async (c) => {
    try {
      const userAgent = c.req.header("user-agent") ?? "";
      const address = clientAddress((name) => c.req.header(name));
      if (isBot(userAgent) || !address) return c.body(null, 204);
      const body = JSON.parse((await c.req.text()).slice(0, 2000)) as { path?: unknown; source?: unknown };
      const path = typeof body.path === "string" ? visitPath(body.path) : null;
      if (!path) return c.body(null, 204);
      const source = typeof body.source === "string" ? cleanSource(body.source) : null;

      if (salt?.day !== today()) {
        const [row] = await db.rpc<{ day: string; salt: string }[]>("visitor_salt");
        salt = row ? { day: row.day, salt: row.salt } : null;
      }
      if (!salt) return c.body(null, 204);
      const visitor = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt.salt}|${address}|${userAgent}`)));
      await db.rpc("record_visit", {
        p_day: salt.day,
        p_visitor: visitor,
        p_view: true,
        p_steps: pageSteps(path),
        p_path: path,
        p_source: source ?? "direct",
        p_device: deviceOf(userAgent),
        p_lang: visitLang(path),
      });
    } catch (error) {
      console.error("visit not counted", error);
    }
    return c.body(null, 204);
  });

  return app;
};
