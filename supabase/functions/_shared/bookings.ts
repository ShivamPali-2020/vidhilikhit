import { Hono } from "hono";
import { z } from "zod";
import type {
  AvailabilityResponse,
  BookingCheckoutResponse,
  BookingResponse,
  CancelBookingResponse,
  PaymentCheckResponse,
  CreateOrderRequest,
  UpdateBookingDetailsRequest,
} from "../../../src/types/api.ts";
import type { BookingService } from "./booking-service.ts";
import type { BackendEnv } from "./env.ts";
import { bearerToken, failure, UUID, type Fetch } from "./http.ts";
import { checkoutSignatureOk, ORDER_ID, PAYMENT_ID } from "./razorpay.ts";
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
});

/** A WhatsApp number in international form. */
export const PHONE = /^\+[1-9]\d{6,14}$/;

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
}) satisfies z.ZodType<CreateOrderRequest>;

const detailsBody = z.object({
  details: orderBody.shape.details,
  phone: orderBody.shape.contact.shape.phone,
}) satisfies z.ZodType<UpdateBookingDetailsRequest>;

const verifyBody = z.object({
  bookingId: z.string().regex(UUID),
  orderId: z.string().regex(ORDER_ID),
  paymentId: z.string().regex(PAYMENT_ID),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
});

/**
 * Public booking routes (the booking and status pages):
 * - `GET /bookings/availability?service=<slug>`: open times, today to the end of the booking window.
 * - `POST /bookings/order`: holds a time and makes the Razorpay order. A
 *   signed-in visitor's booking goes straight into their account; a guest's
 *   joins it later by email.
 * - `POST /bookings/verify`: Checkout's success, checked by its signature.
 * - `GET /bookings/:id`: the status page (the id is a long random UUID).
 * - `GET /bookings/:id/payment`: how the payment stands, asking Razorpay too (the "checking your payment" screen).
 * - `GET /bookings/:id/checkout`: paying a payment link Siddhesh sent (its status page's Pay button).
 * - `POST /bookings/:id/cancel`: the client cancels their own booking.
 * - `POST /bookings/:id/details`: the client changes what they shared, or their WhatsApp number, before the session.
 */
export const bookingRoutes = (env: BackendEnv, fetcher: Fetch, service: BookingService) => {
  const app = new Hono();

  app.use("*", async (c, next) => {
    if (!service.ready) return c.json(failure("not_configured", "Online booking isn't set up yet."), 503);
    await next();
  });

  app.get("/availability", async (c) => {
    const slug = c.req.query("service") ?? "";
    const days = await service.availability(slug);
    return c.json({ ok: true, service: slug, days } satisfies AvailabilityResponse);
  });

  app.post("/order", async (c) => {
    const parsed = orderBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Check the booking details."), 400);
    const token = bearerToken(c.req.header("Authorization"));
    const visitor = token ? await visitorFrom(env, fetcher, token) : null;
    return c.json(await service.createOrder(parsed.data, visitor?.id ?? null));
  });

  app.post("/verify", async (c) => {
    const parsed = verifyBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json(failure("bad_request", "Missing payment details."), 400);
    const { bookingId, orderId, paymentId, signature } = parsed.data;
    if (!(await checkoutSignatureOk(env.razorpayKeySecret, orderId, paymentId, signature))) {
      return c.json(failure("bad_signature", "The payment couldn't be verified."), 400);
    }
    const payment = await service.paymentOf(bookingId);
    if (!payment || payment.razorpay_order_id !== orderId) return c.json(failure("not_found", "No such booking."), 404);
    const booking = await service.recordAuthorization(orderId, paymentId, null);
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
    return c.json({ ok: true, ...(await service.checkPayment(id)) } satisfies PaymentCheckResponse);
  });

  app.get("/:id/checkout", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    return c.json({ ok: true, ...(await service.checkout(id)) } satisfies BookingCheckoutResponse);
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
