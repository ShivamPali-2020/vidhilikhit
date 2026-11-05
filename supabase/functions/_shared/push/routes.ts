import { Hono } from "hono";
import { z } from "zod";
import type { PushSubscribeRequest, PushUnsubscribeRequest } from "../../../../src/types/api.ts";
import type { BackendEnv } from "../env.ts";
import { bearerToken, failure, type Fetch } from "../http.ts";
import { visitorFrom } from "../supabase.ts";
import type { Push } from "./push.ts";

const BASE64URL = /^[A-Za-z0-9_-]+$/;

const subscribeBody = z.object({
  subscription: z.object({
    endpoint: z.url().max(1000).startsWith("https://"),
    keys: z.object({
      p256dh: z.string().min(80).max(100).regex(BASE64URL),
      auth: z.string().min(16).max(30).regex(BASE64URL),
    }),
  }),
  locale: z.enum(["en", "hi", "mr"]),
}) satisfies z.ZodType<PushSubscribeRequest>;

const unsubscribeBody = z.object({ endpoint: z.url().max(1000) }) satisfies z.ZodType<PushUnsubscribeRequest>;

/**
 * The app's notifications, for a signed-in visitor (`Authorization: Bearer`):
 * - `POST /push/subscribe`: this device turns them on (`503 not_configured` without VAPID keys).
 * - `POST /push/unsubscribe`: it turns them off.
 */
export const pushRoutes = (env: BackendEnv, fetcher: Fetch, push: Push) => {
  const app = new Hono();

  app.post("/subscribe", async (c) => {
    if (!push.configured) return c.json(failure("not_configured", "Notifications aren't set up yet."), 503);
    const token = bearerToken(c.req.header("Authorization"));
    const visitor = token ? await visitorFrom(env, fetcher, token) : null;
    if (!visitor) return c.json(failure("unauthorized", "Sign in first."), 401);
    const parsed = subscribeBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "That isn't a push subscription."), 400);
    await push.subscribe(visitor, parsed.data.subscription, parsed.data.locale, c.req.header("User-Agent") ?? "");
    return c.json({ ok: true });
  });

  app.post("/unsubscribe", async (c) => {
    const token = bearerToken(c.req.header("Authorization"));
    const visitor = token ? await visitorFrom(env, fetcher, token) : null;
    if (!visitor) return c.json(failure("unauthorized", "Sign in first."), 401);
    const parsed = unsubscribeBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Missing the device."), 400);
    await push.unsubscribe(visitor.id, parsed.data.endpoint);
    return c.json({ ok: true });
  });

  return app;
};
