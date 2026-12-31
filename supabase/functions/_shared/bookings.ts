import { Hono } from "hono";
import { z } from "zod";
import type {
  AvailabilityResponse,
  BookingCheckoutResponse,
  BookingResponse,
  CancelBookingResponse,
  PaymentCheckResponse,
  CreateOrderRequest,
  QuoteRequest,
  QuoteResponse,
  UpdateBookingDetailsRequest,
  VerifyPaymentRequest,
} from "../../../src/types/api.ts";
import type { BookingService } from "./booking-service.ts";
import type { BackendEnv } from "./env.ts";
import { bearerToken, failure, UUID, type Fetch } from "./http.ts";
import type { RateLimiter } from "./rate-limit.ts";
import { visitorFrom } from "./supabase.ts";

const birth = z.object({
  name: z.string().trim().max(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  place: z.object({
    name: z.string().trim().max(160),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    timeZone: z.string().min(1).max(64),
  }),
});

/** What a consultation asks for (the booking page, the client's changes, and bookings made in the dashboard). */
export const detailsSchema = z.object({
  birth: birth.optional(),
  partner: birth.optional(),
  address: z.string().trim().max(500).optional(),
  question: z.string().trim().max(1000).optional(),
  // A combo's answers by field id; each is checked against the combo's own form (`checkAnswers`).
  answers: z
    .record(z.string().max(40), z.unknown())
    .refine((answers) => Object.keys(answers).length <= 20 && JSON.stringify(answers).length <= 20_000)
    .optional(),
});

/** A WhatsApp number in international form. */
export const PHONE = /^\+[1-9]\d{6,14}$/;

/** The website visit a booking or plan order was made in (Insights → Tracking): where it came from, the anonymous visitor and visit IDs. */
export const journeyBody = {
  source: z.string().max(60).optional(),
  visitor: z.string().regex(UUID).optional(),
  visit: z.string().regex(UUID).optional(),
};

const orderBody = z.object({
  service: z.string().min(1).max(80),
  startsAt: z.iso.datetime(),
  locale: z.enum(["en", "hi", "mr"]),
  contact: z.object({
    name: z.string().trim().min(1).max(80),
    email: z.email().max(254),
    phone: z.string().regex(PHONE),
  }),
  details: detailsSchema,
  marketing: z.boolean().optional(),
  code: z.string().trim().max(40).optional(),
  expectPaise: z.number().int().min(0).max(100_000_000).optional(),
  ...journeyBody,
}) satisfies z.ZodType<CreateOrderRequest>;

const quoteBody = z.object({
  service: z.string().min(1).max(80),
  // As typed so far: an offer for this client applies only when it matches exactly.
  email: z.string().trim().max(254).optional(),
  code: z.string().trim().max(40).optional(),
  // The chosen time, so a plan credit shows only when it falls in the plan's window.
  startsAt: z.string().datetime().optional(),
}) satisfies z.ZodType<QuoteRequest>;

const detailsBody = z.object({
  details: orderBody.shape.details,
  phone: orderBody.shape.contact.shape.phone,
}) satisfies z.ZodType<UpdateBookingDetailsRequest>;

const verifyBody = z.object({
  bookingId: z.string().regex(UUID),
  // The payment window's result as the gateway gave it; that gateway checks it.
  result: z.record(z.string().max(40), z.string().max(400)).refine((result) => Object.keys(result).length <= 12),
}) satisfies z.ZodType<VerifyPaymentRequest>;

/**
 * Public booking routes (the booking and status pages):
 * - `GET /bookings/availability?service=<slug>`: open times, today to the end of the booking window,
 *   and a combo's form as published now (the page may be older than a form Siddhesh just changed).
 * - `POST /bookings/quote`: the price for this client with the best offer, and their code's status.
 * - `POST /bookings/order`: holds a time and makes the payment gateway's order, for
 *   the quoted price (or, made free by an offer, sends the request without
 *   paying). A signed-in visitor's booking goes straight into their account;
 *   a guest's joins it later by email.
 * - `POST /bookings/verify`: the payment window's success, checked with its gateway.
 * - `GET /bookings/:id`: the status page (the id is a long random UUID).
 * - `GET /bookings/:id/payment`: how the payment stands, asking the gateway too (the "checking your payment" screen).
 * - `GET /bookings/:id/checkout`: paying a payment link Siddhesh sent (its status page's Pay button), or paying
 *   again on the booking page while its time is held (`?again=1`: that page opened the window before).
 * - `POST /bookings/:id/cancel`: the client cancels their own booking.
 * - `POST /bookings/:id/details`: the client changes what they shared, or their WhatsApp number, before the session.
 */
export const bookingRoutes = (env: BackendEnv, fetcher: Fetch, service: BookingService, limit: RateLimiter) => {
  const app = new Hono();

  app.use("*", async (c, next) => {
    if (!service.ready) return c.json(failure("not_configured", "Online booking isn't set up yet."), 503);
    // A new booking needs online booking on (Settings → How clients book) and a payment gateway's keys;
    // the status page and what follows a booking (paying a link already sent too) don't.
    if (/\/bookings\/(availability|quote|order)$/.test(c.req.path) && (!service.payable || (await service.bookingMode()) === "whatsapp")) {
      return c.json(failure("not_configured", "Online booking isn't open. Please message Siddhesh on WhatsApp."), 503);
    }
    await next();
  });

  app.get("/availability", async (c) => {
    const slug = c.req.query("service") ?? "";
    const [days, form] = await Promise.all([service.availability(slug), service.liveForm(slug)]);
    return c.json({ ok: true, service: slug, days, ...(form ? { form } : {}) } satisfies AvailabilityResponse);
  });

  app.post("/quote", async (c) => {
    const parsed = quoteBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Check the consultation and code."), 400);
    return c.json({ ok: true, ...(await service.quote(parsed.data)) } satisfies QuoteResponse);
  });

  app.post("/order", async (c) => {
    const parsed = orderBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Check the booking details."), 400);
    const limited = await limit(c, "order", parsed.data.contact.email);
    if (limited) return limited;
    const token = bearerToken(c.req.header("Authorization"));
    const visitor = token ? await visitorFrom(env, fetcher, token) : null;
    return c.json(await service.createOrder(parsed.data, visitor?.id ?? null));
  });

  app.post("/verify", async (c) => {
    const parsed = verifyBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Missing payment details."), 400);
    const { bookingId, result } = parsed.data;
    const limited = await limit(c, "check", bookingId);
    if (limited) return limited;
    const payment = await service.paymentOf(bookingId);
    if (!payment) return c.json(failure("not_found", "No such booking."), 404);
    const paid = await service.gatewayOf(payment).verifyResult(result);
    if (!paid) return c.json(failure("bad_signature", "The payment couldn't be verified."), 400);
    if (paid.orderId !== payment.provider_order_id) return c.json(failure("not_found", "No such booking."), 404);
    const booking = await service.recordAuthorization(payment.provider, paid.orderId, paid.paymentId, paid.method ?? null, paid.captured ?? false, paid);
    if (!booking) return c.json(failure("not_found", "No such booking."), 404);
    return c.json({ ok: true, booking } satisfies BookingResponse);
  });

  app.get("/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    return c.json({ ok: true, booking: await service.publicBooking(id) } satisfies BookingResponse);
  });

  app.get("/:id/payment", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const limited = await limit(c, "check", id);
    if (limited) return limited;
    return c.json({ ok: true, ...(await service.checkPayment(id)) } satisfies PaymentCheckResponse);
  });

  app.get("/:id/checkout", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const limited = await limit(c, "checkout", id);
    if (limited) return limited;
    return c.json({ ok: true, ...(await service.checkout(id, c.req.query("again") === "1")) } satisfies BookingCheckoutResponse);
  });

  app.post("/:id/cancel", async (c) => {
    const id = c.req.param("id");
    const token = bearerToken(c.req.header("Authorization"));
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    const visitor = await visitorFrom(env, fetcher, token);
    if (!visitor) return c.json(failure("unauthorized", "Sign in again."), 401);
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const { booking, terms } = await service.cancel(id, visitor.id);
    return c.json({ ok: true, booking, terms } satisfies CancelBookingResponse);
  });

  app.post("/:id/details", async (c) => {
    const id = c.req.param("id");
    const token = bearerToken(c.req.header("Authorization"));
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    const visitor = await visitorFrom(env, fetcher, token);
    if (!visitor) return c.json(failure("unauthorized", "Sign in again."), 401);
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = detailsBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Some details aren't valid."), 400);
    const booking = await service.updateDetails(id, visitor.id, body.data);
    return c.json({ ok: true, booking } satisfies BookingResponse);
  });

  return app;
};
