import { Hono } from "hono";
import { z } from "zod";
import type { CreditAvailabilityResponse, CreditBookingRequest, FreeRequestResponse } from "../../../../src/types/api.ts";
import type { BookingService } from "../booking-service.ts";
import { detailsSchema, journeyBody, PHONE } from "../bookings.ts";
import type { BackendEnv } from "../env.ts";
import { bearerToken, failure, type Fetch } from "../http.ts";
import { visitorFrom } from "../supabase.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const bookBody = z.object({
  service: z.string().min(1).max(80),
  startsAt: z.iso.datetime(),
  locale: z.enum(["en", "hi", "mr"]),
  contact: z.object({ name: z.string().trim().min(1).max(80), phone: z.string().regex(PHONE) }),
  details: detailsSchema,
  marketing: z.boolean().optional(),
  ...journeyBody,
}) satisfies z.ZodType<CreditBookingRequest>;

/** The same booking, plus the email to book under (the public, no-login path). */
const publicBookBody = bookBody.extend({ email: z.string().trim().min(3).max(200) });

/**
 * Plan-credit routes (docs/subscriptions/SKILL.md). No payment is involved, so
 * WhatsApp booking never stops them.
 * - Signed in (their verified email): `GET /subscriptions/availability?service=<slug>`
 *   and `POST /subscriptions/book`.
 * - **Public, no sign-in** (identified by the email they type - anyone who
 *   knows a subscriber's email can use the credit; Siddhesh still approves
 *   every request): `GET /subscriptions/covered?service=<slug>&email=<email>`
 *   and `POST /subscriptions/book-by-email`. For booking a free consultation
 *   straight from the booking page.
 * A client's own plans and credits are read straight from Supabase (`subscription_lines()`).
 */
export const subscriptionRoutes = (env: BackendEnv, fetcher: Fetch, service: BookingService) => {
  const app = new Hono<{ Variables: { visitor: { id: string; email: string } } }>();

  app.use("*", async (c, next) => {
    if (!service.ready) return c.json(failure("not_configured", "The backend isn't set up yet."), 503);
    // The public email path needs no sign-in (the email in the request identifies the plan).
    if (/\/(covered|book-by-email)$/.test(c.req.path)) return next();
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

  // Public: is this email covered for the consultation, and the open times (no sign-in).
  app.get("/covered", async (c) => {
    const slug = c.req.query("service") ?? "";
    const email = (c.req.query("email") ?? "").trim().toLowerCase();
    if (!EMAIL.test(email)) return c.json(failure("bad_request", "Enter a valid email."), 400);
    return c.json({ ok: true, ...(await service.creditAvailability(slug, email)) } satisfies CreditAvailabilityResponse);
  });

  // Public: book a free consultation with the credit of the plan on that email (no sign-in; a guest booking).
  app.post("/book-by-email", async (c) => {
    const parsed = publicBookBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success || !EMAIL.test(parsed.data.email.trim().toLowerCase())) return c.json(failure("bad_request", "Check the booking details."), 400);
    const { email, ...booking } = parsed.data;
    return c.json((await service.bookWithCredit(booking, { id: null, email: email.trim().toLowerCase() })) satisfies FreeRequestResponse);
  });

  return app;
};
