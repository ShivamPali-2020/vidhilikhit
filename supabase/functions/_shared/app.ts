import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ApiErrorBody, HealthResponse } from "../../../src/types/api.ts";
import { accountRoutes, type Fetch } from "./account.ts";
import type { BackendEnv } from "./env.ts";

/**
 * Every route lives under `/api` — the Edge Function's name, which Supabase puts
 * at the start of the path. Keeping it means the same paths work unchanged if
 * the app moves to Node.js or a Next.js route later.
 */
export const API_BASE_PATH = "/api";

/**
 * The backend app. Routes are added here (or in modules it mounts) as phases
 * progress: bookings, payments, Google, emails, cron (docs/PLAN.md §8).
 */
export const createApp = (env: BackendEnv, fetcher: Fetch = fetch) => {
  const app = new Hono().basePath(API_BASE_PATH);

  // Only the website (and local dev) may call the API from a browser.
  app.use(
    "*",
    cors({
      origin: env.allowedOrigins,
      allowMethods: ["GET", "POST", "OPTIONS"],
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

  app.route("/account", accountRoutes(env, fetcher));

  app.notFound((c) => {
    const body: ApiErrorBody = {
      ok: false,
      error: { code: "not_found", message: `No route for ${c.req.method} ${c.req.path}` },
    };
    return c.json(body, 404);
  });

  app.onError((error, c) => {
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
