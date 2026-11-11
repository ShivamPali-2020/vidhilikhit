import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ApiErrorBody, HealthResponse, LiveOffersResponse, PublicPlansResponse } from "../../../src/types/api.ts";
import { accountRoutes } from "./account.ts";
import { BookingProblem, createBookingService } from "./booking-service.ts";
import { bookingRoutes } from "./bookings.ts";
import type { BackendEnv } from "./env.ts";
import { failure, type Fetch } from "./http.ts";
import { cronRoutes, webhookRoutes } from "./jobs.ts";
import { CampaignProblem } from "./marketing/marketing.ts";
import { marketingRoutes } from "./marketing/routes.ts";
import { googleCallbackRoutes, ownerRoutes } from "./owner.ts";
import { publishRoutes } from "./publish.ts";
import { pushRoutes } from "./push/routes.ts";
import { subscriptionRoutes } from "./subscriptions/routes.ts";

/**
 * Every route lives under `/api` - the Edge Function's name, which Supabase puts
 * at the start of the path. Keeping it means the same paths work unchanged if
 * the app moves to Node.js or a Next.js route later.
 */
export const API_BASE_PATH = "/api";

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

  app.route("/account", accountRoutes(env, fetcher));
  app.route("/bookings", bookingRoutes(env, fetcher, bookings));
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
