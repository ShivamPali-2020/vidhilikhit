import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import type { ApiErrorBody, CreditLinkCheckoutResponse, PaymentProblemRequest, CreditLinkResponse, HealthResponse, LiveOffersResponse, PlanOrderRequest, PlanOrderResponse, PlanOrderStatusResponse, PlanVerifyRequest, PublicPlansResponse } from "../../../src/types/api.ts";
import { accountRoutes } from "./account.ts";
import { BookingProblem, createBookingService } from "./booking-service.ts";
import { bookingRoutes, journeyBody, PHONE } from "./bookings.ts";
import type { BackendEnv } from "./env.ts";
import { deepHealth } from "./health.ts";
import { failure, UUID, type Fetch } from "./http.ts";
import { cronRoutes, webhookRoutes } from "./jobs.ts";
import { CampaignProblem } from "./marketing/marketing.ts";
import { marketingRoutes } from "./marketing/routes.ts";
import { googleCallbackRoutes, ownerRoutes } from "./owner.ts";
import { publishRoutes } from "./publish.ts";
import { pushRoutes } from "./push/routes.ts";
import { subscriptionRoutes } from "./subscriptions/routes.ts";
import { eventRoutes } from "./insights/events.ts";
import { BROWSER_ATTEMPT } from "../../../src/lib/insights/payment-problems.ts";
import { createRateLimiter } from "./rate-limit.ts";
import { createDb } from "./supabase.ts";

/**
 * Every route lives under `/api` - the Edge Function's name, which Supabase puts
 * at the start of the path. Keeping it means the same paths work unchanged if
 * the app moves to Node.js or a Next.js route later.
 */
export const API_BASE_PATH = "/api";

const planOrderBody = z.object({
  planId: z.string().min(1).max(80),
  locale: z.enum(["en", "hi", "mr"]),
  contact: z.object({
    name: z.string().trim().min(1).max(80),
    email: z.email().max(254),
    phone: z.string().regex(PHONE),
  }),
  marketing: z.boolean().optional(),
  expectPaise: z.number().int().min(0).max(100_000_000).optional(),
  visitor: journeyBody.visitor,
  visit: journeyBody.visit,
}) satisfies z.ZodType<PlanOrderRequest>;

const paymentProblemBody = z
  .object({
    bookingId: z.string().regex(UUID).optional(),
    orderId: z.string().regex(UUID).optional(),
    kind: z.enum(["dropped", "not_opened"]),
    attempt: z.string().regex(BROWSER_ATTEMPT),
    reason: z.string().max(200).optional(),
  })
  .refine((body) => Boolean(body.bookingId) !== Boolean(body.orderId)) satisfies z.ZodType<PaymentProblemRequest>;

const planVerifyBody = z.object({
  orderId: z.string().min(1).max(80),
  result: z.record(z.string().max(80), z.string().max(4000)),
}) satisfies z.ZodType<PlanVerifyRequest>;

/**
 * The backend app: account, bookings and payments, the owner's actions,
 * publishing the dashboard's content, Google Calendar, the payment gateway's
 * webhook, the app's notifications, marketing emails' unsubscribe link and the
 * scheduled sweep (docs/backend/SKILL.md).
 * `now` is injectable so tests can fix the clock.
 */
export const createApp = (env: BackendEnv, fetcher: Fetch = fetch, now: () => number = Date.now) => {
  const app = new Hono().basePath(API_BASE_PATH);
  const bookings = createBookingService(env, fetcher, now);
  const limit = createRateLimiter(env, createDb(env, fetcher));

  // Only the website (and local dev) may call the API from a browser.
  app.use(
    "*",
    cors({
      origin: env.allowedOrigins,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      maxAge: 86_400,
    }),
  );

  app.get("/health", (c) => {
    const body: HealthResponse = {
      ok: true,
      service: "vidhilikhit-api",
      runtime: env.runtime,
      time: new Date().toISOString(),
    };
    return c.json(body);
  });

  // For UptimeRobot (docs/deployment/SKILL.md → Monitoring): the database and the sweep; 503 when either is wrong.
  app.get("/health/deep", async (c) => {
    const body = await deepHealth(env, fetcher, now);
    c.header("Cache-Control", "no-store");
    return c.json(body, body.ok ? 200 : 503);
  });

  // The sales running now, for the website's prices and banner: public, kept a minute by browsers.
  app.get("/offers", async (c) => {
    const offers = await bookings.liveOffers().catch((error: unknown) => {
      console.error("offers not readable", error);
      return [];
    });
    c.header("Cache-Control", "public, max-age=60");
    return c.json({ ok: true, offers } satisfies LiveOffersResponse);
  });

  // The plans shown on the website (the Subscriptions band and /plans/): public, kept a minute by browsers.
  app.get("/plans", async (c) => {
    const plans = await bookings.publicPlans().catch((error: unknown) => {
      console.error("plans not readable", error);
      return [];
    });
    c.header("Cache-Control", "public, max-age=60");
    return c.json({ ok: true, plans } satisfies PublicPlansResponse);
  });

  // Buying a plan online (docs/subscriptions/SKILL.md → Buying a plan online): a guest by email, like a booking.
  app.post("/plans/order", async (c) => {
    const parsed = planOrderBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Check the plan and your details."), 400);
    const limited = await limit(c, "order", parsed.data.contact.email);
    if (limited) return limited;
    return c.json((await bookings.purchasePlan(parsed.data)) satisfies PlanOrderResponse);
  });

  app.post("/plans/verify", async (c) => {
    const parsed = planVerifyBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Missing payment details."), 400);
    const limited = await limit(c, "check", parsed.data.orderId);
    if (limited) return limited;
    return c.json({ ok: true, ...(await bookings.verifyPlanPayment(parsed.data.orderId, parsed.data.result)) } satisfies PlanOrderStatusResponse);
  });

  app.get("/plans/order/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such order."), 404);
    return c.json({ ok: true, ...(await bookings.planOrderStatus(id)) } satisfies PlanOrderStatusResponse);
  });

  // A payment link for credits (docs/subscriptions/SKILL.md → Credit packs → Payment link): its page, and paying it (then `/plans/verify`).
  app.get("/plans/link/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such payment link."), 404);
    const check = c.req.query("check") === "1";
    // Only the check asks the gateway.
    const limited = check ? await limit(c, "check", id) : null;
    if (limited) return limited;
    return c.json({ ok: true, ...(await bookings.creditLink(id, check)) } satisfies CreditLinkResponse);
  });

  app.get("/plans/link/:id/checkout", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such payment link."), 404);
    const limited = await limit(c, "checkout", id);
    if (limited) return limited;
    return c.json({ ok: true, ...(await bookings.creditLinkCheckout(id, c.req.query("again") === "1")) } satisfies CreditLinkCheckoutResponse);
  });

  // Insights (docs/dashboard/SKILL.md → Insights): what only the browser sees about a payment, sent as text (no preflight).
  app.post("/payments/problem", async (c) => {
    let raw: unknown = null;
    try {
      raw = JSON.parse((await c.req.text()).slice(0, 2000));
    } catch {
      raw = null;
    }
    const parsed = paymentProblemBody.safeParse(raw);
    if (!parsed.success) return c.json(failure("bad_request", "Check the report."), 400);
    const limited = await limit(c, "problem", parsed.data.bookingId ?? parsed.data.orderId ?? "");
    if (limited) return limited;
    await bookings.reportPaymentProblem(parsed.data);
    return c.json({ ok: true as const });
  });

  // The website's journey steps, through its Cloudflare Worker at `/e`: never the address (always 204).
  app.route("/e", eventRoutes(createDb(env, fetcher), now));

  app.route("/account", accountRoutes(env, fetcher));
  app.route("/bookings", bookingRoutes(env, fetcher, bookings, limit));
  app.route("/subscriptions", subscriptionRoutes(env, fetcher, bookings));
  app.route("/admin", ownerRoutes(env, fetcher, bookings));
  app.route("/content", publishRoutes(env, fetcher));
  app.route("/google", googleCallbackRoutes(env, bookings));
  app.route("/push", pushRoutes(env, fetcher, bookings.push));
  app.route("/marketing", marketingRoutes(bookings.marketing));
  app.route("/webhooks", webhookRoutes(bookings));
  app.route("/cron", cronRoutes(env, bookings));

  app.notFound((c) => {
    const body: ApiErrorBody = {
      ok: false,
      error: { code: "not_found", message: `No route for ${c.req.method} ${c.req.path}` },
    };
    return c.json(body, 404);
  });

  app.onError((error, c) => {
    if (error instanceof BookingProblem || error instanceof CampaignProblem) return c.json(failure(error.code, error.message), error.status);
    // Full details go to the function logs; the caller gets a generic message.
    console.error(error);
    const body: ApiErrorBody = {
      ok: false,
      error: { code: "internal_error", message: "Something went wrong. Please try again." },
    };
    return c.json(body, 500);
  });

  return app;
};
