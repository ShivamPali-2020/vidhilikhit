import { Hono } from "hono";
import { z } from "zod";
import type { SubscriptionRequest, SubscriptionResponse } from "../../../../src/types/api.ts";
import { failure, UUID } from "../http.ts";
import type { Marketing } from "./marketing.ts";

const subscriptionBody = z.object({
  token: z.string().regex(UUID),
  campaign: z.string().regex(UUID).optional(),
}) satisfies z.ZodType<SubscriptionRequest>;

/**
 * The unsubscribe link's routes (no sign-in: the link's secret is the proof):
 * - `POST /marketing/unsubscribe` with `{ token, campaign? }` (the website's
 *   unsubscribe page), or `?t=…&c=…` (a mail app's one-click button, RFC 8058)
 * - `GET /marketing/unsubscribe?t=…&c=…`: a mail app that opens the link
 *   instead goes to the unsubscribe page (a GET never changes anything, so
 *   link checkers can't unsubscribe anyone)
 * - `POST /marketing/resubscribe` with `{ token }`: "Subscribe again"
 */
export const marketingRoutes = (marketing: Marketing) => {
  const app = new Hono();

  const fromQuery = (t: string | undefined, c: string | undefined) => subscriptionBody.safeParse({ token: t, ...(c ? { campaign: c } : {}) });

  app.post("/unsubscribe", async (c) => {
    const body = c.req.query("t") ? fromQuery(c.req.query("t"), c.req.query("c")) : subscriptionBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "This link isn't complete."), 400);
    return c.json({ ok: true, subscribed: await marketing.unsubscribe(body.data.token, body.data.campaign) } satisfies SubscriptionResponse);
  });

  app.get("/unsubscribe", async (c) => {
    const body = fromQuery(c.req.query("t"), c.req.query("c"));
    if (!body.success) return c.json(failure("bad_request", "This link isn't complete."), 400);
    return c.redirect(marketing.unsubscribePage(await marketing.localeOf(body.data.token), body.data.token, body.data.campaign), 303);
  });

  app.post("/resubscribe", async (c) => {
    const body = subscriptionBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "This link isn't complete."), 400);
    return c.json({ ok: true, subscribed: await marketing.resubscribe(body.data.token) } satisfies SubscriptionResponse);
  });

  return app;
};
