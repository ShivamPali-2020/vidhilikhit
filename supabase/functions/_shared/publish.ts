import { Hono } from "hono";
import type { PublishResponse, PublishStatusResponse } from "../../../src/types/api.ts";
import type { BackendEnv } from "./env.ts";
import { bearerToken, failure, type Fetch } from "./http.ts";
import { createDb, isAdmin, visitorFrom } from "./supabase.ts";

/**
 * Publishing the dashboard's content (`/content/*`, owner and admins):
 * - `GET /content/publish`: whether a deploy hook is set (so the dashboard can say the site will rebuild);
 * - `POST /content/publish`: every saved draft goes live (`publish_content()`, logged), then
 *   Cloudflare's deploy hook rebuilds the site with it, in about two minutes.
 * The backend's own reads (prices, names) follow at once.
 */
export const publishRoutes = (env: BackendEnv, fetcher: Fetch) => {
  const app = new Hono<{ Variables: { userId: string } }>();
  const db = createDb(env, fetcher);

  app.use("*", async (c, next) => {
    const token = bearerToken(c.req.header("Authorization"));
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    if (!env.supabaseUrl || !env.supabaseSecretKey) return c.json(failure("not_configured", "The content store isn't set up yet."), 503);
    const visitor = await visitorFrom(env, fetcher, token);
    if (!visitor) return c.json(failure("unauthorized", "Sign in again."), 401);
    if (!(await isAdmin(env, fetcher, token))) return c.json(failure("forbidden", "Only Siddhesh and his team can do this."), 403);
    c.set("userId", visitor.id);
    await next();
  });

  app.get("/publish", (c) => c.json({ ok: true, deployHook: Boolean(env.deployHookUrl) } satisfies PublishStatusResponse));

  app.post("/publish", async (c) => {
    const [published] = await db.rpc<{ published_at: string; keys: string[] }[]>("publish_content", { p_by: c.get("userId") });
    if (!published) throw new Error("publish_content returned nothing");
    let build: PublishResponse["build"] = "not_configured";
    if (env.deployHookUrl) {
      try {
        const response = await fetcher(env.deployHookUrl, { method: "POST" });
        build = response.ok ? "started" : "failed";
        if (!response.ok) console.error(`deploy hook refused: ${response.status} ${await response.text()}`);
      } catch (error) {
        console.error("deploy hook unreachable", error);
        build = "failed";
      }
    }
    return c.json({ ok: true, publishedAt: published.published_at, keys: published.keys, build } satisfies PublishResponse);
  });

  return app;
};
