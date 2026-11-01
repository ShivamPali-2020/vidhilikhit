import { Hono } from "hono";
import { z } from "zod";
import { meetLink } from "../../../src/lib/booking-rules/meet.ts";
import type {
  AddMeetRequest,
  ConfirmRequest,
  GoogleConnectResponse,
  GoogleStatusResponse,
  OwnerActionResponse,
  OwnerTimesResponse,
  RescheduleRequest,
  ShareNotesRequest,
  ShareNotesResponse,
} from "../../../src/types/api.ts";
import type { BookingService } from "./booking-service.ts";
import type { BackendEnv } from "./env.ts";
import { readState, signState } from "./google.ts";
import { bearerToken, failure, UUID, type Fetch } from "./http.ts";
import { isAdmin, visitorFrom } from "./supabase.ts";

/** The connect step must finish within this long. */
const CONNECT_MINUTES = 10;

const confirmBody = z.object({ startsAt: z.iso.datetime().optional() }) satisfies z.ZodType<ConfirmRequest>;
const rescheduleBody = z.object({ startsAt: z.iso.datetime() }) satisfies z.ZodType<RescheduleRequest>;
const shareNotesBody = z.object({ files: z.number().int().min(0).max(100) }) satisfies z.ZodType<ShareNotesRequest>;
const addMeetBody = z.object({ url: z.string().max(300).optional() }) satisfies z.ZodType<AddMeetRequest>;

/** Only pages of the website (or local development) may be returned to after connecting Google. */
const allowedReturn = (env: BackendEnv, returnTo: string): string | null => {
  try {
    const url = new URL(returnTo);
    const origins = new Set([...env.allowedOrigins, env.siteUrl].filter(Boolean));
    return origins.has(url.origin) ? url.toString() : null;
  } catch {
    return null;
  }
};

/**
 * The owner's and admins' routes (`/admin/*`), each checked with the
 * person's session and `is_admin()`:
 * - `POST /admin/bookings/:id/confirm` (optionally `{ startsAt }`: confirm at another time)
 * - `POST /admin/bookings/:id/reschedule` (`{ startsAt }`: move a confirmed session)
 * - `GET /admin/bookings/:id/times`: open times the booking can move to
 * - `POST /admin/bookings/:id/decline`
 * - `POST /admin/bookings/:id/meet` (optionally `{ url }`): a meeting link for a confirmed session without one
 * - `POST /admin/bookings/:id/notes/share` (`{ files }`): emails the client that their session notes are ready
 * - `GET /admin/google`, `POST /admin/google/connect`, `POST /admin/google/disconnect`
 */
export const ownerRoutes = (env: BackendEnv, fetcher: Fetch, service: BookingService) => {
  const app = new Hono<{ Variables: { userId: string } }>();

  app.use("*", async (c, next) => {
    const token = bearerToken(c.req.header("Authorization"));
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    const visitor = await visitorFrom(env, fetcher, token);
    if (!visitor) return c.json(failure("unauthorized", "Sign in again."), 401);
    if (!(await isAdmin(env, fetcher, token))) return c.json(failure("forbidden", "Only Siddhesh and his team can do this."), 403);
    if (!service.ready) return c.json(failure("not_configured", "Online booking isn't set up yet."), 503);
    c.set("userId", visitor.id);
    await next();
  });

  app.post("/bookings/:id/confirm", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = confirmBody.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) return c.json(failure("bad_request", "That time isn't valid."), 400);
    const { booking, calendar } = await service.confirm(id, body.data.startsAt);
    return c.json({ ok: true, booking, calendar } satisfies OwnerActionResponse);
  });

  app.post("/bookings/:id/reschedule", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = rescheduleBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Choose the new time."), 400);
    const { booking, calendar } = await service.reschedule(id, body.data.startsAt);
    return c.json({ ok: true, booking, calendar } satisfies OwnerActionResponse);
  });

  app.get("/bookings/:id/times", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    return c.json({ ok: true, days: await service.ownerTimes(id) } satisfies OwnerTimesResponse);
  });

  app.post("/bookings/:id/decline", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = z.object({ note: z.string().max(400).optional() }).safeParse(await c.req.json().catch(() => ({})));
    const booking = await service.decline(id, body.success ? (body.data.note ?? "") : "");
    return c.json({ ok: true, booking } satisfies OwnerActionResponse);
  });

  app.post("/bookings/:id/meet", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = addMeetBody.safeParse(await c.req.json().catch(() => ({})));
    const pasted = body.success && body.data.url ? meetLink(body.data.url) : undefined;
    if (!body.success || pasted === null) return c.json(failure("bad_meet_link", "That isn't a Google Meet link."), 400);
    const { booking, calendar } = await service.addMeet(id, pasted);
    return c.json({ ok: true, booking, calendar } satisfies OwnerActionResponse);
  });

  app.post("/bookings/:id/notes/share", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = shareNotesBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "How many files?"), 400);
    const { sharedAt } = await service.shareNotes(id, body.data.files);
    return c.json({ ok: true, sharedAt } satisfies ShareNotesResponse);
  });

  app.get("/google", async (c) => {
    if (!service.google.configured) return c.json(failure("not_configured", "Google Calendar isn't set up yet."), 503);
    return c.json({ ok: true, ...(await service.google.status()) } satisfies GoogleStatusResponse);
  });

  app.post("/google/connect", async (c) => {
    if (!service.google.configured) return c.json(failure("not_configured", "Google Calendar isn't set up yet."), 503);
    const body = z.object({ returnTo: z.string().max(500) }).safeParse(await c.req.json().catch(() => null));
    const returnTo = body.success ? allowedReturn(env, body.data.returnTo) : null;
    if (!returnTo) return c.json(failure("bad_request", "Can't return there."), 400);
    const state = await signState(env, { userId: c.get("userId"), returnTo, expires: Date.now() + CONNECT_MINUTES * 60_000 });
    return c.json({ ok: true, url: service.google.authUrl(state) } satisfies GoogleConnectResponse);
  });

  app.post("/google/disconnect", async (c) => {
    if (!service.google.configured) return c.json(failure("not_configured", "Google Calendar isn't set up yet."), 503);
    await service.google.disconnect();
    return c.json({ ok: true, connected: false, email: null, connectedAt: null } satisfies GoogleStatusResponse);
  });

  return app;
};

/**
 * `GET /google/callback`: where Google sends the owner back. The signed
 * `state` proves the connect step started on our dashboard (by an admin, in
 * the last 10 minutes); the page is then reopened with `?google=…`.
 */
export const googleCallbackRoutes = (env: BackendEnv, service: BookingService) => {
  const app = new Hono();

  app.get("/callback", async (c) => {
    const state = await readState(env, c.req.query("state") ?? "", Date.now());
    if (!state) return c.redirect(`${env.siteUrl}/dashboard/?google=failed`, 302);
    const back = (result: string) => {
      const url = new URL(state.returnTo);
      url.searchParams.set("google", result);
      return c.redirect(url.toString(), 302);
    };
    const code = c.req.query("code");
    if (!code) return back(c.req.query("error") === "access_denied" ? "denied" : "failed");
    try {
      await service.google.connect(code, state.userId);
      return back("connected");
    } catch (error) {
      console.error("Google connect failed", error);
      return back(error instanceof Error && error.message === "missing_scope" ? "missing_scope" : "failed");
    }
  });

  return app;
};
