import { Hono } from "hono";
import { z } from "zod";
import type { CreditAvailabilityResponse, CreditBookingRequest, FreeRequestResponse } from "../../../../src/types/api.ts";
import type { BookingService } from "../booking-service.ts";
import { detailsSchema, PHONE } from "../bookings.ts";
import type { BackendEnv } from "../env.ts";
import { bearerToken, failure, type Fetch } from "../http.ts";
import { visitorFrom } from "../supabase.ts";

const bookBody = z.object({
  service: z.string().min(1).max(80),
  startsAt: z.iso.datetime(),
  locale: z.enum(["en", "hi", "mr"]),
  contact: z.object({ name: z.string().trim().min(1).max(80), phone: z.string().regex(PHONE) }),
  details: detailsSchema,
  marketing: z.boolean().optional(),
}) satisfies z.ZodType<CreditBookingRequest>;

/**
 * A client's plan routes (docs/subscriptions/SKILL.md), signed in, whatever
 * the booking mode (no payment is involved, so WhatsApp booking doesn't stop
 * them):
 * - `GET /subscriptions/availability?service=<slug>`: open times while a plan of theirs covering it runs.
 * - `POST /subscriptions/book`: a booking paid with one of its credits (a request for Siddhesh, like a free one).
 * Their plans and credits themselves are read straight from Supabase (`subscription_lines()`).
 */
export const subscriptionRoutes = (env: BackendEnv, fetcher: Fetch, service: BookingService) => {
  const app = new Hono<{ Variables: { visitor: { id: string; email: string } } }>();

  app.use("*", async (c, next) => {
    if (!service.ready) return c.json(failure("not_configured", "The backend isn't set up yet."), 503);
    const token = bearerToken(c.req.header("Authorization"));
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    const visitor = await visitorFrom(env, fetcher, token);
    if (!visitor?.email) return c.json(failure("unauthorized", "Sign in again."), 401);
    c.set("visitor", visitor);
    await next();
  });

  app.get("/availability", async (c) => {
    const slug = c.req.query("service") ?? "";
    return c.json({ ok: true, ...(await service.creditAvailability(slug, c.get("visitor").email)) } satisfies CreditAvailabilityResponse);
  });

  app.post("/book", async (c) => {
    const parsed = bookBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Check the booking details."), 400);
    return c.json((await service.bookWithCredit(parsed.data, c.get("visitor"))) satisfies FreeRequestResponse);
  });

  return app;
};
