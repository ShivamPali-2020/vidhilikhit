import { Hono } from "hono";
import { z } from "zod";
import { meetingLink } from "../../../src/lib/booking-rules/meet.ts";
import { attachmentName, attachmentProblem } from "../../../src/lib/notes/attachments.ts";
import { DIRECT_PAYMENT_METHODS, REFERENCE_MAX } from "../../../src/lib/payments/direct.ts";
import { REFUND_VIAS } from "../../../src/lib/payments/refunds.ts";
import type {
  AddClientRequest,
  AddClientResponse,
  AddMeetRequest,
  AssignSubscriptionRequest,
  AssignSubscriptionResponse,
  GiveCreditsRequest,
  GiveCreditsResponse,
  ChangeMeetRequest,
  BookingResponse,
  CampaignActionResponse,
  ConfirmRequest,
  CreateOwnerBookingRequest,
  CreateOwnerBookingResponse,
  DirectPaymentRequest,
  GoogleConnectResponse,
  GoogleStatusResponse,
  NotOwedRequest,
  OwnerActionResponse,
  OwnerTimesResponse,
  RefundByHandEdit,
  RefundByHandRequest,
  RefundRequest,
  RescheduleRequest,
  SendCampaignRequest,
  ShareNotesResponse,
  ChoosePaymentGatewayRequest,
  EmailDeliveryResponse,
  PaymentGatewaysResponse,
  PaymentsHealthResponse,
  PaymentReminderResponse,
  WeeklyTestResponse,
  TeamDetailsRequest,
  TestCampaignResponse,
  UpdateClientRequest,
  UpdateClientResponse,
} from "../../../src/types/api.ts";
import type {
  CalendarEventRequest,
  CalendarEventResponse,
  CalendarFlagRequest,
  CalendarFlagResponse,
  CalendarGoogleResponse,
  CalendarSettingsRequest,
  CalendarSettingsResponse,
} from "../../../src/types/calendar.ts";
import type { BookingService } from "./booking-service.ts";
import { detailsSchema, PHONE } from "./bookings.ts";
import { emailDelivery, MESSAGE_ID } from "./emails/send.ts";
import type { BackendEnv } from "./env.ts";
import { readState, signState } from "./google.ts";
import { bearerToken, failure, UUID, type Fetch } from "./http.ts";
import { roleOf, visitorFrom } from "./supabase.ts";

/** The connect step must finish within this long. */
const CONNECT_MINUTES = 10;

const confirmBody = z.object({ startsAt: z.iso.datetime().optional(), endsAt: z.iso.datetime().optional() }) satisfies z.ZodType<ConfirmRequest>;
const teamDetailsBody = z.object({ details: detailsSchema }) satisfies z.ZodType<TeamDetailsRequest>;
const rescheduleBody = z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime().optional() }) satisfies z.ZodType<RescheduleRequest>;
const addMeetBody = z.object({ url: z.string().max(300).optional() }) satisfies z.ZodType<AddMeetRequest>;
const changeMeetBody = z.object({ url: z.string().max(300), notify: z.boolean() }) satisfies z.ZodType<ChangeMeetRequest>;
const sendCampaignBody = z.object({ at: z.iso.datetime().optional() }) satisfies z.ZodType<SendCampaignRequest>;
const gatewayBody = z.object({ provider: z.enum(["razorpay", "cashfree", "phonepe"]) }) satisfies z.ZodType<ChoosePaymentGatewayRequest>;
const refundBody = z.object({
  amountPaise: z.number().int().min(0).max(10_000_000),
  cancel: z.boolean(),
  note: z.string().max(400).optional(),
  notify: z.boolean(),
}) satisfies z.ZodType<RefundRequest>;
/** A refund sent by hand, as recorded (`RefundByHandRequest`); the day and the amount are checked again by the backend. */
const byHandFields = {
  amountPaise: z.number().int().min(100).max(10_000_000),
  via: z.enum(REFUND_VIAS).optional(),
  reference: z.string().max(REFERENCE_MAX * 2).optional(),
  refundedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(400).optional(),
  notify: z.boolean(),
};
const byHandBody = z.object({ ...byHandFields, replaces: z.string().regex(UUID).optional(), cancelPlan: z.boolean().optional() }) satisfies z.ZodType<RefundByHandRequest>;
const byHandEditBody = z.object(byHandFields) satisfies z.ZodType<RefundByHandEdit>;
const notOwedBody = z.object({ note: z.string().trim().min(1).max(300) }) satisfies z.ZodType<NotOwedRequest>;
const clientBody = z.object({
  email: z.email().max(254),
  name: z.string().trim().min(1).max(80),
  phone: z.union([z.literal(""), z.string().regex(PHONE)]),
  locale: z.enum(["en", "hi", "mr"]),
  newEmail: z.email().max(254).optional(),
}) satisfies z.ZodType<UpdateClientRequest>;

const addClientBody = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(254),
  phone: z.union([z.literal(""), z.string().regex(PHONE)]),
  locale: z.enum(["en", "hi", "mr"]),
  gender: z.enum(["male", "female"]).nullable().optional(),
  birth: detailsSchema.shape.birth.nullable(),
  note: z.string().max(4000).optional(),
  notify: z.boolean(),
}) satisfies z.ZodType<AddClientRequest>;

const calendarSettingsBody = z.object({
  alsoInvite: z.array(z.email().max(254)).max(10),
  calendars: z.array(z.email().max(254)).max(5),
}) satisfies z.ZodType<CalendarSettingsRequest>;
const calendarEventBody = z
  .object({ title: z.string().trim().min(1).max(120), startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })
  .refine((event) => Date.parse(event.endsAt) > Date.parse(event.startsAt) && Date.parse(event.endsAt) - Date.parse(event.startsAt) <= 24 * 3_600_000) satisfies z.ZodType<CalendarEventRequest>;
const calendarFlagBody = z.object({ action: z.enum(["accept", "restore", "dismiss"]) }) satisfies z.ZodType<CalendarFlagRequest>;
/** The Calendar page asks for at most this many days of Google's events at once. */
const CALENDAR_DAYS = 62;

/** ₹1 (Razorpay's least) to ₹1,00,000. */
const amountPaise = z.number().int().min(100).max(10_000_000);
/** How money paid directly came, and its reference (both optional). */
const directPayment = { method: z.enum(DIRECT_PAYMENT_METHODS).optional(), reference: z.string().max(REFERENCE_MAX * 2).optional() };
const directPaymentBody = z.object(directPayment) satisfies z.ZodType<DirectPaymentRequest>;

const ownerBookingBody = z.object({
  service: z.string().min(1).max(80),
  startsAt: z.iso.datetime(),
  locale: z.enum(["en", "hi", "mr"]),
  contact: z.object({
    name: z.string().trim().min(1).max(80),
    email: z.email().max(254),
    phone: z.union([z.literal(""), z.string().regex(PHONE)]),
  }),
  details: detailsSchema,
  payment: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("outside"), amountPaise, ...directPayment }),
    z.object({ kind: z.literal("free") }),
    z.object({ kind: z.literal("link"), amountPaise, payBy: z.iso.datetime() }),
    z.object({ kind: z.literal("subscription") }),
  ]),
  note: z.string().max(400).optional(),
  notify: z.boolean(),
  websiteRef: z.string().max(40).optional(),
}) satisfies z.ZodType<CreateOwnerBookingRequest>;

const remindBody = z
  .object({ bookingId: z.string().regex(UUID).optional(), orderId: z.string().regex(UUID).optional() })
  .refine((body) => Boolean(body.bookingId) !== Boolean(body.orderId));

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const assignBody = z.object({
  email: z.email().max(254),
  name: z.string().trim().max(80).optional(),
  locale: z.enum(["en", "hi", "mr"]).optional(),
  planId: z.string().regex(UUID),
  startDate: z.string().regex(DATE),
  lastDate: z.string().regex(DATE).optional(),
  credits: z.array(z.object({ lineId: z.string().min(1).max(40), credits: z.number().int().min(1).max(100) })).max(12).optional(),
  payment: z.discriminatedUnion("kind", [z.object({ kind: z.literal("outside"), amountPaise: z.number().int().min(0).max(100_000_000), ...directPayment }), z.object({ kind: z.literal("free") })]),
  note: z.string().max(500).optional(),
  notify: z.boolean(),
}) satisfies z.ZodType<AssignSubscriptionRequest>;

const creditsBody = z.object({
  email: z.email().max(254),
  name: z.string().trim().max(80).optional(),
  locale: z.enum(["en", "hi", "mr"]).optional(),
  label: z.string().trim().max(80).optional(),
  lines: z
    .array(z.object({ id: z.string().min(1).max(40), services: z.array(z.string().min(1).max(80)).min(1).max(12), credits: z.number().int().min(1).max(100) }))
    .min(1)
    .max(12),
  startDate: z.string().regex(DATE),
  lastDate: z.string().regex(DATE),
  payment: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("outside"), amountPaise: z.number().int().min(0).max(100_000_000), ...directPayment }),
    z.object({ kind: z.literal("free") }),
    z.object({ kind: z.literal("link"), amountPaise: z.number().int().min(100).max(100_000_000), payBy: z.iso.datetime() }),
  ]),
  note: z.string().max(500).optional(),
  notify: z.boolean(),
}) satisfies z.ZodType<GiveCreditsRequest>;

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
 * The owner's and the team's routes (`/admin/*`), each checked with the
 * person's session and `my_role()`. Refunds, cancelling a confirmed session,
 * changing a client's details and connecting Google Calendar are for owners only:
 * - `POST /admin/bookings`: a booking made for a client (paid to Siddhesh, free, or a payment link)
 * - `GET /admin/times?service=<slug>`: open times for booking a consultation (no minimum notice)
 * - `POST /admin/bookings/:id/confirm` (optionally `{ startsAt, endsAt }`: confirm at another time or length)
 * - `POST /admin/bookings/:id/details` (`{ details }`): correct or add what the client shared
 * - `POST /admin/bookings/:id/reschedule` (`{ startsAt, endsAt? }`: move a confirmed session to any time, or change its length)
 * - `GET /admin/bookings/:id/times`: open times the booking can move to
 * - `POST /admin/bookings/:id/decline` (a confirmed session: owners only)
 * - `POST /admin/bookings/:id/refund` (owners only; `RefundRequest`): a refund at the gateway (owed by hand when it won't take it)
 * - `POST /admin/bookings/:id/refunds`, `POST /admin/subscriptions/:id/refunds` (owners only; `RefundByHandRequest`): a refund sent by hand, recorded
 * - `PATCH`/`DELETE /admin/refunds/:id` (owners only; `RefundByHandEdit`): a refund sent by hand corrected or removed
 * - `POST /admin/refunds/:id/not-owed` (owners only; `NotOwedRequest`): a refund still to send by hand that isn't owed after all
 * - `POST /admin/payments/remind` (`PaymentReminderRequest`): "Having trouble paying?" emailed again from Insights → Payments (`nothing_to_pay` once paid or booked since)
 * - `POST /admin/insights/weekly-test` (owners; `WeeklyTestResponse`): last week's Monday Insights email to the signed-in owner now (Team → Send me a test; `email_failed` when it couldn't go)
 * - `POST /admin/clients` (owners only; `UpdateClientRequest`): a client's contact details on all their bookings and their record
 * - `POST /admin/clients/new` (`AddClientRequest`): a client added by hand (`already_client` when the email is one), welcomed by email when asked
 * - `POST /admin/bookings/:id/meet` (optionally `{ url }`): a meeting link for a confirmed session without one
 * - `PUT /admin/bookings/:id/meet` (`{ url, notify }`): a confirmed session's meeting link changed to any https link
 * - `POST /admin/subscriptions` (owners; `AssignSubscriptionRequest`): a plan given to a client
 * - `POST /admin/credits` (`GiveCreditsRequest`; the team: complimentary only): credits given without a plan (a credit pack), or (owners) a payment link for them
 * - `POST /admin/credits/links/:id/cancel` (owners): a payment link for credits taken back before it's paid
 * - `POST /admin/bookings/:id/notes/share` (a form with `files`): emails the client their session notes with the files attached (never stored)
 * - `GET /admin/google`, `POST /admin/google/connect`, `POST /admin/google/disconnect` (connecting: owners only)
 * - `GET /admin/calendar?from=&to=`: Google's events and busy times for the Calendar page (titles: owners only)
 * - `GET`/`PUT /admin/calendar/settings` (owners): "Also invite" and the other calendars read for busy times
 * - `POST /admin/calendar/events`, `PATCH`/`DELETE /admin/calendar/events/:id` (owners): busy events written to Google Calendar
 * - `POST /admin/bookings/:id/calendar` (`{ action }`): a session moved or deleted in Google Calendar: move it too, put the event back, or leave it
 * - `POST /admin/campaigns/:id/send` (owners; optionally `{ at }`), `/cancel` (unschedule or stop), `/test` (to the owner)
 */
export const ownerRoutes = (env: BackendEnv, fetcher: Fetch, service: BookingService) => {
  const app = new Hono<{ Variables: { userId: string; email: string; owner: boolean } }>();

  app.use("*", async (c, next) => {
    const token = bearerToken(c.req.header("Authorization"));
    if (!token) return c.json(failure("unauthorized", "Sign in first."), 401);
    const visitor = await visitorFrom(env, fetcher, token);
    if (!visitor) return c.json(failure("unauthorized", "Sign in again."), 401);
    const role = await roleOf(env, fetcher, token);
    if (role === "client") return c.json(failure("forbidden", "Only Siddhesh and his team can do this."), 403);
    // Only the database: without a payment gateway's keys everything works but payment links (refused when made).
    if (!service.ready) return c.json(failure("not_configured", "The backend isn't set up yet."), 503);
    c.set("userId", visitor.id);
    c.set("email", visitor.email);
    c.set("owner", role === "owner");
    await next();
  });

  const ownersOnly = () => failure("owner_only", "Only an owner can do this.");

  app.post("/bookings", async (c) => {
    const body = ownerBookingBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the booking details."), 400);
    return c.json({ ok: true, ...(await service.createByOwner(body.data, c.get("userId"))) } satisfies CreateOwnerBookingResponse);
  });

  // A plan given to a client (owners): theirs at once, emailed when `notify`.
  app.post("/subscriptions", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const body = assignBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the plan, the dates and the payment."), 400);
    const subscriptionId = await service.assignSubscription(body.data, c.get("userId"));
    return c.json({ ok: true, subscriptionId } satisfies AssignSubscriptionResponse);
  });

  // Credits without a plan: owners, and the team when they're complimentary (no money).
  app.post("/credits", async (c) => {
    const body = creditsBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the consultations, the dates and the payment."), 400);
    return c.json({ ok: true, ...(await service.giveCredits(body.data, c.get("userId"), c.get("owner"))) } satisfies GiveCreditsResponse);
  });

  // Taking back a payment link for credits not paid yet: owners (it holds an amount).
  app.post("/credits/links/:id/cancel", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such payment link."), 404);
    await service.cancelCreditLink(id);
    return c.json({ ok: true });
  });

  app.get("/times", async (c) => {
    const slug = c.req.query("service") ?? "";
    return c.json({ ok: true, days: await service.ownerServiceTimes(slug) } satisfies OwnerTimesResponse);
  });

  app.post("/bookings/:id/confirm", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = confirmBody.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) return c.json(failure("bad_request", "That time isn't valid."), 400);
    const { booking, calendar } = await service.confirm(id, body.data.startsAt, body.data.endsAt);
    return c.json({ ok: true, booking, calendar } satisfies OwnerActionResponse);
  });

  app.post("/bookings/:id/details", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = teamDetailsBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Some details aren't valid."), 400);
    return c.json({ ok: true, booking: await service.updateDetailsByTeam(id, body.data.details) } satisfies BookingResponse);
  });

  // How a booking paid directly came, and its reference (owners: it's money, for invoices).
  app.post("/bookings/:id/direct-payment", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = directPaymentBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check how it was paid and the reference."), 400);
    return c.json({ ok: true, booking: await service.updateDirectPayment(id, body.data) } satisfies BookingResponse);
  });

  app.post("/bookings/:id/reschedule", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = rescheduleBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Choose the new time."), 400);
    const { booking, calendar } = await service.reschedule(id, body.data.startsAt, body.data.endsAt);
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
    const booking = await service.decline(id, body.success ? (body.data.note ?? "") : "", c.get("owner"));
    return c.json({ ok: true, booking } satisfies OwnerActionResponse);
  });

  app.post("/bookings/:id/refund", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = refundBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the refund amount."), 400);
    const { booking, refund } = await service.refundByOwner(id, body.data);
    return c.json({ ok: true, booking, ...(refund ? { refund } : {}) } satisfies OwnerActionResponse);
  });

  // A refund sent by hand (on the gateway's own dashboard, or by UPI, bank or cash), recorded: owners (it's money).
  app.post("/bookings/:id/refunds", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = byHandBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the amount, the day and the reference."), 400);
    return c.json({ ok: true, booking: await service.refundByHand(id, body.data, c.get("userId")) } satisfies BookingResponse);
  });

  app.post("/subscriptions/:id/refunds", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such plan."), 404);
    const body = byHandBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the amount, the day and the reference."), 400);
    await service.refundPlanByHand(id, body.data, c.get("userId"));
    return c.json({ ok: true });
  });

  app.patch("/refunds/:id", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such refund."), 404);
    const body = byHandEditBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the amount, the day and the reference."), 400);
    await service.editRefundByHand(id, body.data, c.get("userId"));
    return c.json({ ok: true });
  });

  app.delete("/refunds/:id", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such refund."), 404);
    await service.removeRefundByHand(id, c.get("userId"));
    return c.json({ ok: true });
  });

  // A reminder to someone who couldn't pay (owners and the team: no amounts in it).
  app.post("/payments/remind", async (c) => {
    const body = remindBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Say which booking or order."), 400);
    const at = await service.remindPayment(body.data, c.get("userId"));
    return c.json({ ok: true, at } satisfies PaymentReminderResponse);
  });

  // Team → Send me a test: last week's Monday email to this owner, now.
  app.post("/insights/weekly-test", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const to = c.get("email").toLowerCase();
    if (!(await service.sendWeeklyTest(to))) return c.json(failure("email_failed", "The email couldn't be sent. Try again in a minute."), 502);
    return c.json({ ok: true, to } satisfies WeeklyTestResponse);
  });

  // A refund still to send by hand that isn't owed after all (the client took another time or a credit instead).
  app.post("/refunds/:id/not-owed", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such refund."), 404);
    const body = notOwedBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Say why it isn't owed."), 400);
    await service.notOwed(id, body.data, c.get("userId"));
    return c.json({ ok: true });
  });

  app.post("/clients", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const body = clientBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the client's details."), 400);
    return c.json({ ok: true, ...(await service.updateClient(body.data, c.get("userId"))) } satisfies UpdateClientResponse);
  });

  // Owners and the team add a client they know of (no money involved).
  app.post("/clients/new", async (c) => {
    const body = addClientBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the client's details."), 400);
    return c.json({ ok: true, ...(await service.addClient(body.data, c.get("userId"))) } satisfies AddClientResponse);
  });

  app.post("/campaigns/:id/send", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such campaign."), 404);
    const body = sendCampaignBody.safeParse(await c.req.json().catch(() => ({})));
    if (!body.success) return c.json(failure("bad_request", "That time isn't valid."), 400);
    return c.json({ ok: true, ...(await service.marketing.schedule(id, body.data.at)) } satisfies CampaignActionResponse);
  });

  app.post("/campaigns/:id/cancel", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such campaign."), 404);
    return c.json({ ok: true, ...(await service.marketing.cancel(id)) } satisfies CampaignActionResponse);
  });

  app.post("/campaigns/:id/test", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such campaign."), 404);
    const sent = await service.marketing.test(id, c.get("email"), "");
    return c.json({ ok: true, to: c.get("email"), ...sent } satisfies TestCampaignResponse);
  });

  /** Which payment gateway new orders use, and every gateway with its keys set or not (Settings). */
  app.get("/payments/gateway", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    return c.json({ ok: true, ...(await service.paymentGateways()) } satisfies PaymentGatewaysResponse);
  });

  /** An owner pings every gateway now (live authenticated probe) to see which are up - to switch if the active one is down. */
  app.get("/payments/health", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    return c.json({ ok: true, ...(await service.paymentsHealth()) } satisfies PaymentsHealthResponse);
  });

  /** An owner switches the gateway new orders use (Razorpay holds money until confirmed; Cashfree charges at once). */
  app.post("/payments/gateway", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const body = gatewayBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "No such payment gateway."), 400);
    return c.json({ ok: true, ...(await service.choosePaymentGateway(body.data.provider, c.get("email"))) } satisfies PaymentGatewaysResponse);
  });

  /** What the email service did with an email it accepted (a campaign's test): its delivery log. */
  app.get("/campaigns/delivery", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.query("id") ?? "";
    if (!MESSAGE_ID.test(id)) return c.json(failure("bad_request", "No such email."), 400);
    const delivery = await emailDelivery(env, fetcher, id).catch((error: unknown) => {
      console.error("delivery log not readable", error);
      return null;
    });
    if (!delivery) return c.json(failure("unavailable", "The email service's log couldn't be read."), 502);
    return c.json({ ok: true, ...delivery } satisfies EmailDeliveryResponse);
  });

  app.post("/bookings/:id/meet", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = addMeetBody.safeParse(await c.req.json().catch(() => ({})));
    const pasted = body.success && body.data.url ? meetingLink(body.data.url) : undefined;
    if (!body.success || pasted === null) return c.json(failure("bad_meet_link", "That isn't a meeting link (it must start with https://)."), 400);
    const { booking, calendar } = await service.addMeet(id, pasted);
    return c.json({ ok: true, booking, calendar } satisfies OwnerActionResponse);
  });

  app.put("/bookings/:id/meet", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = changeMeetBody.safeParse(await c.req.json().catch(() => null));
    const url = body.success ? meetingLink(body.data.url) : null;
    if (!body.success || !url) return c.json(failure("bad_meet_link", "That isn't a meeting link (it must start with https://)."), 400);
    const { booking, calendar } = await service.changeMeet(id, url, body.data.notify);
    return c.json({ ok: true, booking, calendar } satisfies OwnerActionResponse);
  });

  // A form with the files to attach (`files`, none for the note alone). They're checked here as in the dashboard, emailed, and never stored.
  app.post("/bookings/:id/notes/share", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const form = await c.req.raw.formData().catch(() => null);
    if (!form) return c.json(failure("bad_request", "Send the files as a form."), 400);
    const files = form.getAll("files").filter((value): value is File => typeof value !== "string");
    const problem = attachmentProblem(files.map((file) => ({ name: file.name, type: file.type, size: file.size })));
    if (problem?.kind === "type") return c.json(failure("bad_file", `${problem.name} can't be attached.`), 400);
    if (problem) return c.json(failure("too_large", "Too many files, or too large for one email."), 413);
    const attachments = await Promise.all(files.map(async (file) => ({ name: attachmentName(file.name), bytes: new Uint8Array(await file.arrayBuffer()) })));
    const { sharedAt, files: sent } = await service.shareNotes(id, attachments);
    return c.json({ ok: true, sharedAt, files: sent } satisfies ShareNotesResponse);
  });

  app.get("/calendar", async (c) => {
    const from = Date.parse(c.req.query("from") ?? "");
    const to = Date.parse(c.req.query("to") ?? "");
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > CALENDAR_DAYS * 86_400_000) {
      return c.json(failure("bad_request", "Pick at most 62 days."), 400);
    }
    return c.json((await service.calendarLayer(from, to, c.get("owner"))) satisfies CalendarGoogleResponse);
  });

  app.get("/calendar/settings", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    return c.json({ ok: true, ...(await service.calendarSettings()) } satisfies CalendarSettingsResponse);
  });

  app.put("/calendar/settings", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const body = calendarSettingsBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Check the email addresses."), 400);
    await service.saveCalendarSettings(body.data);
    return c.json({ ok: true, ...(await service.calendarSettings()) } satisfies CalendarSettingsResponse);
  });

  app.post("/calendar/events", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const body = calendarEventBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Give it a title, and an end after the start (at most a day)."), 400);
    const block = await service.addBusyEvent(body.data.title, body.data.startsAt, body.data.endsAt);
    return c.json({ ok: true, block } satisfies CalendarEventResponse);
  });

  app.patch("/calendar/events/:id", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!/^[\w-]{1,200}$/.test(id)) return c.json(failure("not_found", "No such event."), 404);
    const body = calendarEventBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Give it a title, and an end after the start (at most a day)."), 400);
    const block = await service.updateBusyEvent(id, body.data.title, body.data.startsAt, body.data.endsAt);
    return c.json({ ok: true, block } satisfies CalendarEventResponse);
  });

  app.delete("/calendar/events/:id", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    const id = c.req.param("id");
    if (!/^[\w-]{1,200}$/.test(id)) return c.json(failure("not_found", "No such event."), 404);
    await service.removeBusyEvent(id);
    return c.json({ ok: true });
  });

  app.post("/bookings/:id/calendar", async (c) => {
    const id = c.req.param("id");
    if (!UUID.test(id)) return c.json(failure("not_found", "No such booking."), 404);
    const body = calendarFlagBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(failure("bad_request", "Choose what to do."), 400);
    return c.json({ ok: true, booking: await service.resolveCalendarFlag(id, body.data.action) } satisfies CalendarFlagResponse);
  });

  app.get("/google", async (c) => {
    if (!service.google.configured) return c.json(failure("not_configured", "Google Calendar isn't set up yet."), 503);
    return c.json({ ok: true, ...(await service.google.status()) } satisfies GoogleStatusResponse);
  });

  app.post("/google/connect", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
    if (!service.google.configured) return c.json(failure("not_configured", "Google Calendar isn't set up yet."), 503);
    const body = z.object({ returnTo: z.string().max(500) }).safeParse(await c.req.json().catch(() => null));
    const returnTo = body.success ? allowedReturn(env, body.data.returnTo) : null;
    if (!returnTo) return c.json(failure("bad_request", "Can't return there."), 400);
    const state = await signState(env, { userId: c.get("userId"), returnTo, expires: Date.now() + CONNECT_MINUTES * 60_000 });
    return c.json({ ok: true, url: service.google.authUrl(state) } satisfies GoogleConnectResponse);
  });

  app.post("/google/disconnect", async (c) => {
    if (!c.get("owner")) return c.json(ownersOnly(), 403);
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
