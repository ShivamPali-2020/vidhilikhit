import { beforeEach, describe, expect, it } from "vitest";
import type {
  AddClientRequest,
  AssignSubscriptionRequest,
  AssignSubscriptionResponse,
  AvailabilityResponse,
  BookingCheckoutResponse,
  BookingResponse,
  CancelBookingResponse,
  CreateOrderRequest,
  CreateOrderResponse,
  CreateOwnerBookingRequest,
  CreateOwnerBookingResponse,
  CreditAvailabilityResponse,
  CreditBookingRequest,
  CreditLinkCheckoutResponse,
  CreditLinkResponse,
  FreeRequestResponse,
  GiveCreditsResponse,
  GoogleConnectResponse,
  OwnerActionResponse,
  OwnerTimesResponse,
  PaymentCheckResponse,
  PlanOrderResponse,
  PlanOrderStatusResponse,
  PublicPlansResponse,
  QuoteResponse,
  RefundByHandRequest,
  RefundRequest,
  ShareNotesResponse,
  SweepResponse,
  GiveCreditsRequest,
} from "../../../src/types/api.ts";
import type { CalendarEventResponse, CalendarFlagResponse, CalendarGoogleResponse, CalendarSettingsResponse } from "../../../src/types/calendar.ts";
import { createApp } from "./app.ts";
import { encryptText, hmacHex } from "./crypto.ts";
import { readEnv } from "./env.ts";
import { signState } from "./google.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

const TOKEN_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
const vars = {
  SUPABASE_URL: SUPABASE,
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "razorpay-secret",
  PAYMENT_PROVIDER: "razorpay",
  RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
  GOOGLE_CLIENT_ID: "google-client",
  GOOGLE_CLIENT_SECRET: "google-secret",
  GOOGLE_TOKEN_KEY: TOKEN_KEY,
  CRON_SECRET: "cron-secret",
  RESEND_API_KEY: "re_test",
  SITE_URL: "https://vidhilikhit.example",
  ALLOWED_ORIGINS: "https://vidhilikhit.example,http://localhost:3000",
};
const env = readEnv(vars, "node");

/** Monday 2 November 2026, 8 am IST. */
let clock = Date.parse("2026-11-02T08:00:00+05:30");
const HOUR = 3_600_000;
/** Tuesday 10:00 IST: an open time. */
const TUESDAY_10 = "2026-11-03T04:30:00.000Z";

let world: ReturnType<typeof createWorld>;
/** Clients the team added: their profiles, noted as added (accounts the team made, or the client's own). */
const addedProfiles = () => world.tables.profiles!.filter((row) => row.added_at);
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  clock = Date.parse("2026-11-02T08:00:00+05:30");
  world = createWorld(() => clock);
  app = createApp(env, world.fetcher, () => clock);
});

const birth = { name: "Asha Patil", date: "1994-08-15", time: "06:45", place: { name: "Pusad", latitude: 19.91, longitude: 77.57, timeZone: "Asia/Kolkata" } };
const order = (overrides: Partial<CreateOrderRequest> = {}): CreateOrderRequest => ({
  service: "career-consultation",
  startsAt: TUESDAY_10,
  locale: "en",
  contact: { name: "Asha Patil", email: "Asha@Example.com", phone: "+919876543210" },
  details: { birth },
  ...overrides,
});

const post = (path: string, body: unknown, token?: string, headers: Record<string, string> = {}) =>
  app.request(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

/** Books (Tuesday 10:00 unless told otherwise) and pays (Checkout's handler), returning the booking id. */
const bookAndPay = async (token?: string, overrides: Partial<CreateOrderRequest> = {}, paymentId = "pay_TESTPAY01") => {
  const created = (await (await post("/bookings/order", order(overrides), token)).json()) as CreateOrderResponse;
  const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|${paymentId}`);
  await post("/bookings/verify", { bookingId: created.bookingId, result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } });
  return created.bookingId;
};

/** A second client asking for the same time. */
const ravi = { contact: { name: "Ravi Deshmukh", email: "ravi@example.com", phone: "+919800000000" } };

const connectGoogle = async () =>
  world.tables.google_connection!.push({ id: true, email: "calendar@example.com", refresh_token: await encryptText(TOKEN_KEY, "refresh"), connected_at: "x" });

const slotsOn = async (date: string) =>
  ((await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse).days.find(
    (day) => day.date === date,
  )!.slots;

const errorCode = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

const bookingRow = (id: string) => world.tables.bookings!.find((row) => row.id === id)!;
const paymentRow = (id: string) => world.tables.payments!.find((row) => row.booking_id === id)!;
const historyOf = (id: string) => world.tables.booking_events!.filter((row) => row.booking_id === id).map((row) => [row.kind, row.note ?? null]);

describe("availability", () => {
  it("offers open times minus confirmed sessions and Google Calendar busy time; requests take nothing", async () => {
    await connectGoogle();
    world.settings.calendarBusy = [{ start: "2026-11-03T05:30:00Z", end: "2026-11-03T06:30:00Z" }]; // 11:00–12:00 IST
    const response = await app.request("/api/bookings/availability?service=career-consultation");
    expect(((await response.json()) as AvailabilityResponse).days).toHaveLength(31);

    const id = await bookAndPay();
    expect(await slotsOn("2026-11-03")).toContain(TUESDAY_10); // only requested: still open to others
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const tuesday = await slotsOn("2026-11-03");
    expect(tuesday).not.toContain(TUESDAY_10); // confirmed
    expect(tuesday).not.toContain("2026-11-03T05:00:00.000Z"); // 10:30: inside the gap
    expect(tuesday).not.toContain("2026-11-03T05:30:00.000Z"); // 11:00: Google busy
    expect(tuesday).toContain("2026-11-03T06:30:00.000Z"); // 12:00
  });

  it("knows only real consultations", async () => {
    expect((await app.request("/api/bookings/availability?service=palm-reading")).status).toBe(404);
  });

  it("says so when payments aren't set up", async () => {
    const bare = createApp(readEnv({}, "node"), world.fetcher);
    expect((await bare.request("/api/bookings/availability?service=career-consultation")).status).toBe(503);
  });
});

describe("availability saved in the dashboard", () => {
  const TUESDAY_ONLY = [[], [], [["17:00", "18:00"]], [], [], [], []];
  const save = (row: Record<string, unknown> = {}) =>
    world.tables.availability!.push({ id: true, hours: TUESDAY_ONLY, gap_minutes: 0, step_minutes: 15, min_notice_minutes: 0, max_days_ahead: 7, ...row });
  const days = async () => ((await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse).days;

  it("replaces the hours, start times, notice and booking window in the config", async () => {
    save();
    const open = await days();
    expect(open).toHaveLength(8);
    expect(open.find((day) => day.date === "2026-11-03")!.slots).toEqual([
      "2026-11-03T11:30:00.000Z", // 17:00
      "2026-11-03T11:45:00.000Z", // 17:15
      "2026-11-03T12:00:00.000Z", // 17:30: a 25-minute session still ends by 18:00
    ]);
    expect(open.filter((day) => day.date !== "2026-11-03" && day.date !== "2026-11-10").every((day) => day.slots.length === 0)).toBe(true);
  });

  it("gives new bookings the saved gap", async () => {
    save({ hours: [[], [["10:00", "13:00"]], [["10:00", "13:00"]], [], [], [], []], gap_minutes: 20 });
    const id = await bookAndPay();
    expect(bookingRow(id)).toMatchObject({ gap_minutes: 20, busy_until: "2026-11-03T05:15:00.000Z" });
  });

  it("falls back to the config when the saved row doesn't make sense", async () => {
    save({ hours: [[["13:00", "10:00"]], [], [], [], [], [], []] });
    expect(await days()).toHaveLength(31);
    expect(await slotsOn("2026-11-03")).toContain(TUESDAY_10);
  });

  it("keeps time off closed to clients, and refuses to book into it", async () => {
    world.tables.time_off!.push({ id: "off-1", starts_at: "2026-11-03T04:30:00Z", ends_at: "2026-11-03T07:30:00Z", all_day: false, note: "" });
    const tuesday = await slotsOn("2026-11-03");
    expect(tuesday).not.toContain(TUESDAY_10);
    expect(tuesday).toContain("2026-11-03T11:30:00.000Z"); // the evening is open
    const response = await post("/bookings/order", order());
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("slot_taken");
  });

  it("offers the owner times past the booking window, not in time off, yet confirms at any time he chooses", async () => {
    save({ hours: [[], [["10:00", "13:00"]], [["10:00", "13:00"]], [], [], [], []] });
    world.tables.time_off!.push({ id: "off-2", starts_at: "2026-11-09T18:30:00Z", ends_at: "2026-11-10T18:30:00Z", all_day: true, note: "" });
    const id = await bookAndPay();
    const owner = ((await (await app.request(`/api/admin/bookings/${id}/times`, { headers: { Authorization: "Bearer owner-token" } })).json()) as OwnerTimesResponse).days;
    expect(owner).toHaveLength(61);
    expect(owner.find((day) => day.date === "2026-11-10")!.slots).toEqual([]); // away all day
    expect(owner.find((day) => day.date === "2026-12-01")!.slots).toContain("2026-12-01T04:30:00.000Z");
    const move = (await (await post(`/admin/bookings/${id}/confirm`, { startsAt: "2026-11-10T04:30:00.000Z" }, "owner-token")).json()) as OwnerActionResponse;
    expect(move.booking).toMatchObject({ status: "confirmed", startsAt: "2026-11-10T04:30:00.000Z" }); // he chose it, away or not
  });
});

describe("POST /bookings/order", () => {
  it("holds the time and makes a manual-capture order for the price in the config", async () => {
    const response = await post("/bookings/order", { ...order(), amountPaise: 100 });
    expect(response.status).toBe(200);
    const body = (await response.json()) as CreateOrderResponse;
    expect(body).toMatchObject({ amountPaise: 329_900, currency: "INR", checkout: { provider: "razorpay", publicKey: "rzp_test_key" } });
    const booking = bookingRow(body.bookingId);
    expect(booking).toMatchObject({ status: "held", contact_email: "asha@example.com", user_id: null, amount_paise: 329_900, gap_minutes: 10 });
    expect(world.razorpay[0]?.body).toMatchObject({
      amount: 329_900,
      receipt: booking.reference,
      payment: { capture: "manual", capture_options: { manual_expiry_period: 1440, refund_speed: "normal" } },
    });
    expect(paymentRow(body.bookingId)).toMatchObject({ provider_order_id: body.checkout.orderId, status: "created" });
  });

  it("puts a signed-in visitor's booking in their account", async () => {
    const body = (await (await post("/bookings/order", order(), "client-token")).json()) as CreateOrderResponse;
    expect(bookingRow(body.bookingId).user_id).toBe("user-client");
  });

  it("welcomes several requests for one time, but refuses a time that isn't offered or is confirmed", async () => {
    expect((await post("/bookings/order", order({ startsAt: "2026-11-03T04:45:00.000Z" }))).status).toBe(409);
    const first = await bookAndPay();
    expect((await post("/bookings/order", order(ravi))).status).toBe(200);
    await post(`/admin/bookings/${first}/confirm`, {}, "owner-token");
    const late = await post("/bookings/order", order({ contact: { name: "Meera", email: "meera@example.com", phone: "+919811111111" } }));
    expect(late.status).toBe(409);
    expect(await errorCode(late)).toBe("slot_taken");
  });

  it("asks for what the consultation needs", async () => {
    expect((await post("/bookings/order", order({ service: "match-making", details: { birth } }))).status).toBe(400);
    expect((await post("/bookings/order", order({ service: "match-making", details: { birth, partner: birth } }))).status).toBe(200);
    expect((await post("/bookings/order", order({ service: "prasna-analysis", startsAt: "2026-11-04T04:30:00.000Z", details: { question: "Will I move?" } }))).status).toBe(200);
    expect((await post("/bookings/order", order({ contact: { name: "A", email: "a@example.com", phone: "98765" } }))).status).toBe(400);
  });

  it("frees the time again when Razorpay is down", async () => {
    world.settings.razorpayDown = true;
    const response = await post("/bookings/order", order());
    expect(response.status).toBe(502);
    expect(world.tables.bookings![0]?.status).toBe("expired");
  });
});

describe("paying", () => {
  it("rejects a forged Checkout signature", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    const response = await post("/bookings/verify", {
      bookingId: created.bookingId,
      result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTPAY01", razorpay_signature: "0".repeat(64) },
    });
    expect(response.status).toBe(400);
    expect(bookingRow(created.bookingId).status).toBe("held");
  });

  it("waits for Siddhesh once paid, and emails the client and the owner once", async () => {
    const id = await bookAndPay();
    // 24 hours after paying, less 30 minutes (earlier than 2 hours before the session).
    expect(bookingRow(id)).toMatchObject({ status: "awaiting_approval", confirm_by: "2026-11-03T02:00:00.000Z" });
    expect(paymentRow(id)).toMatchObject({ status: "authorized", provider_payment_id: "pay_TESTPAY01" });
    expect(world.emails.map((email) => email.to)).toEqual(["asha@example.com", "owner@example.com"]);
    expect(world.emails[1]?.html).toContain("+919876543210");

    // The webhook arrives afterwards: nothing changes, no second email.
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTPAY01", order_id: paymentRow(id).provider_order_id, method: "upi" } } } });
    const response = await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(response.status).toBe(200);
    expect(world.emails).toHaveLength(2);
  });

  it("emails the team members who asked for booking emails, and not an owner who turned them off", async () => {
    world.tables.admin_emails = [
      { email: "owner@example.com", is_owner: true, notify: false },
      { email: "priya@example.com", is_owner: false, notify: true },
      { email: "helper@example.com", is_owner: false, notify: null },
    ];
    await bookAndPay();
    expect(world.emails.map((email) => email.to)).toEqual(["asha@example.com", "priya@example.com"]);
  });

  it("records a payment from the webhook alone (the client closed the tab)", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTPAY02", order_id: created.checkout.orderId, method: "card" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(bookingRow(created.bookingId).status).toBe("awaiting_approval");
    expect(paymentRow(created.bookingId).method).toBe("card");
  });

  it("ignores webhooks with a wrong signature", async () => {
    const response = await post("/webhooks/razorpay", JSON.stringify({ event: "payment.authorized" }), undefined, { "X-Razorpay-Signature": "nope" });
    expect(response.status).toBe(400);
  });

  it("shows the status page without the client's details", async () => {
    const id = await bookAndPay();
    const body = (await (await app.request(`/api/bookings/${id}`)).json()) as BookingResponse;
    expect(body.booking).toMatchObject({ status: "awaiting_approval", serviceSlug: "career-consultation", meetUrl: null, payment: { status: "authorized" } });
    expect(JSON.stringify(body)).not.toContain("asha@example.com");
  });
});

describe("the owner", () => {
  it("only admins may confirm or decline", async () => {
    const id = await bookAndPay();
    expect((await post(`/admin/bookings/${id}/confirm`, {})).status).toBe(401);
    expect((await post(`/admin/bookings/${id}/confirm`, {}, "client-token")).status).toBe(403);
  });

  it("confirming charges the held payment, adds the calendar event with Meet, and tells the client", async () => {
    world.tables.google_connection!.push({ id: true, email: "calendar@example.com", refresh_token: await encryptText(TOKEN_KEY, "refresh"), connected_at: "x" });
    const id = await bookAndPay();
    const response = await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const body = (await response.json()) as OwnerActionResponse;
    expect(body.calendar).toBe("added");
    expect(body.booking).toMatchObject({ status: "confirmed", meetUrl: "https://meet.google.com/abc-defg-hij" });
    expect(world.razorpay.at(-1)).toEqual({ path: "/v1/payments/pay_TESTPAY01/capture", body: { amount: 329_900, currency: "INR" } });
    expect(paymentRow(id).status).toBe("captured");
    const event = world.google.find((call) => call.url.includes("/events?conferenceDataVersion"))!;
    expect(event.url).toContain("conferenceDataVersion=1");
    expect(event.url).toContain("sendUpdates=all");
    expect(event.body).toMatchObject({ attendees: [{ email: "asha@example.com" }], start: { dateTime: TUESDAY_10 } });
    expect(world.emails.at(-1)).toMatchObject({ to: "asha@example.com", key: `confirmed-${id}` });
    expect(world.emails.at(-1)?.html).toContain("https://meet.google.com/abc-defg-hij");
  });

  it("charges exactly what the client authorized when a bank's instant discount took some off", async () => {
    world.settings.razorpayPayments.pay_TESTOFFER1 = { amount: 299_900, offers: { entity: "collection", count: 1, items: [{ id: "offer_HDFC10" }] } };
    const id = await bookAndPay(undefined, {}, "pay_TESTOFFER1");
    expect(world.razorpay.some((call) => call.path === "/v1/payments/pay_TESTOFFER1")).toBe(true);
    expect(paymentRow(id)).toMatchObject({ status: "authorized", amount_paise: 299_900, order_paise: 329_900, gateway_offer: "offer_HDFC10" });
    expect(bookingRow(id)).toMatchObject({
      amount_paise: 299_900,
      gateway_discount_paise: 30_000,
      gateway_offer: "offer_HDFC10",
      gateway_offer_details: { provider: "razorpay", id: "offer_HDFC10", code: null, title: null, discountPaise: 30_000, cashbackPaise: 0 },
    });
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(world.razorpay.at(-1)).toEqual({ path: "/v1/payments/pay_TESTOFFER1/capture", body: { amount: 299_900, currency: "INR" } });
  });

  it("takes the authorized amount from Razorpay's webhook when Checkout's handler never arrived", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTOFFER2", order_id: created.checkout.orderId, amount: 309_900, method: "card" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(bookingRow(created.bookingId)).toMatchObject({ status: "awaiting_approval", amount_paise: 309_900, gateway_discount_paise: 20_000, gateway_offer: null });
    expect(historyOf(created.bookingId).map(([kind]) => kind)).toEqual(["payment_authorized", "gateway_offer"]);
  });

  it("names Razorpay's offer when Checkout's result arrives after the webhook", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTOFFER3", order_id: created.checkout.orderId, amount: 299_900, method: "card" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(bookingRow(created.bookingId)).toMatchObject({ gateway_offer: null, gateway_offer_details: { id: null, discountPaise: 30_000 } });

    world.settings.razorpayPayments.pay_TESTOFFER3 = { amount: 299_900, offers: { entity: "collection", count: 1, items: [{ id: "offer_SBI5" }] } };
    const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|pay_TESTOFFER3`);
    await post("/bookings/verify", { bookingId: created.bookingId, result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTOFFER3", razorpay_signature: signature } });
    expect(bookingRow(created.bookingId)).toMatchObject({ amount_paise: 299_900, gateway_offer: "offer_SBI5", gateway_offer_details: { id: "offer_SBI5", discountPaise: 30_000 } });
  });

  it("notes the payment received once in the history, even when Razorpay's webhook says so too", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const event = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TESTPAY01", order_id: paymentRow(id).provider_order_id, method: "upi" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(historyOf(id).map(([kind]) => kind)).toEqual(["payment_authorized", "payment_received", "confirmed"]);
  });

  it("when the held payment can't be charged, nothing is confirmed and the history says why", async () => {
    const id = await bookAndPay();
    world.settings.razorpayDown = true;
    const response = await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe("capture_failed");
    expect(bookingRow(id).status).toBe("awaiting_approval");
    expect(paymentRow(id).status).toBe("authorized");
    expect(historyOf(id).at(-1)?.[0]).toBe("capture_failed");
  });

  it("confirms without a Meet link while Google isn't connected", async () => {
    const id = await bookAndPay();
    const body = (await (await post(`/admin/bookings/${id}/confirm`, {}, "owner-token")).json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "not_connected", booking: { status: "confirmed", meetUrl: null } });
  });

  it("adds a Meet link later to a session confirmed before Google was connected, and emails the client", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const notYet = await post(`/admin/bookings/${id}/meet`, {}, "owner-token");
    expect(notYet.status).toBe(409);
    expect(await errorCode(notYet)).toBe("not_connected");

    await connectGoogle();
    const body = (await (await post(`/admin/bookings/${id}/meet`, {}, "owner-token")).json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "added", booking: { meetUrl: "https://meet.google.com/abc-defg-hij" } });
    expect(bookingRow(id).calendar_event_id).toBe("event-1");
    expect(world.google.find((call) => call.url.includes("/events?"))?.body).toMatchObject({ attendees: [{ email: "asha@example.com" }] });
    expect(world.emails.at(-1)).toMatchObject({ to: "asha@example.com", key: `meet-${id}` });
    expect(world.emails.at(-1)?.html).toContain("https://meet.google.com/abc-defg-hij");
    expect(world.tables.booking_events!.some((event) => event.booking_id === id && event.kind === "meet_added")).toBe(true);
    // Only once.
    expect(await errorCode(await post(`/admin/bookings/${id}/meet`, {}, "owner-token"))).toBe("has_meet");
  });

  it("gives a session confirmed before Google was connected a Meet by itself in the sweep, and emails the client", async () => {
    const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect((await sweep()).meetLinks).toBe(0); // not connected: nothing to do
    expect(bookingRow(id).meet_url).toBeNull();

    await connectGoogle();
    expect((await sweep()).meetLinks).toBe(1);
    expect(bookingRow(id)).toMatchObject({ meet_url: "https://meet.google.com/abc-defg-hij", calendar_event_id: "event-1" });
    expect(world.google.find((call) => call.url.includes("/events?conferenceDataVersion"))?.body).toMatchObject({ attendees: [{ email: "asha@example.com" }] });
    expect(world.emails.at(-1)).toMatchObject({ to: "asha@example.com", key: `meet-${id}` });
    expect(historyOf(id).at(-1)).toEqual(["meet_added", null]);
    expect((await sweep()).meetLinks).toBe(0); // once
  });

  it("adds a Meet to an event Google made without one, and never replaces a pasted link", async () => {
    const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
    await connectGoogle();
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    // As if Google had given the event no Meet link.
    Object.assign(bookingRow(id), { meet_url: null, calendar_event_id: "event-9" });
    expect((await sweep()).meetLinks).toBe(1);
    expect(world.google.some((call) => call.url.includes("/events/event-9?conferenceDataVersion=1"))).toBe(true);
    expect(bookingRow(id)).toMatchObject({ meet_url: "https://meet.google.com/new-meet-lnk", calendar_event_id: "event-9" });

    const pasted = await bookAndPay(undefined, { ...ravi, startsAt: "2026-11-03T06:30:00.000Z" }, "pay_TESTPAY02");
    await post(`/admin/bookings/${pasted}/confirm`, {}, "owner-token");
    Object.assign(bookingRow(pasted), { meet_url: "https://meet.google.com/xyz-abcd-efg" });
    const calls = world.google.length;
    expect((await sweep()).meetLinks).toBe(0);
    expect(world.google.slice(calls).some((call) => call.url.includes("conferenceDataVersion"))).toBe(false);
  });

  it("takes a pasted meeting link (any https link) without touching the calendar", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(await errorCode(await post(`/admin/bookings/${id}/meet`, { url: "http://zoom.us/j/123" }, "owner-token"))).toBe("bad_meet_link");
    expect(await errorCode(await post(`/admin/bookings/${id}/meet`, { url: "javascript:alert(1)" }, "owner-token"))).toBe("bad_meet_link");
    const body = (await (await post(`/admin/bookings/${id}/meet`, { url: "meet.google.com/XYZ-ABCD-EFG?authuser=0" }, "owner-token")).json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "pasted", booking: { meetUrl: "https://meet.google.com/xyz-abcd-efg" } });
    expect(world.google.some((call) => call.url.includes("/events"))).toBe(false);
    expect(world.emails.at(-1)?.html).toContain("https://meet.google.com/xyz-abcd-efg");
  });

  const put = (path: string, body: unknown, token?: string) =>
    app.request(`/api${path}`, { method: "PUT", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

  it("changes a session's link to Zoom: the calendar's link too, the history, and an email naming Zoom", async () => {
    await connectGoogle();
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const calls = world.google.length;
    const response = await put(`/admin/bookings/${id}/meet`, { url: "us02web.zoom.us/j/8123456789?pwd=abc", notify: true }, "owner-token");
    expect(response.status).toBe(200);
    const body = (await response.json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "updated", booking: { meetUrl: "https://us02web.zoom.us/j/8123456789?pwd=abc" } });
    // Google's own Meet comes off the event, and the new link is its place.
    const patch = world.google.slice(calls).find((call) => call.url.includes("/events/event-1"));
    expect(patch?.body).toMatchObject({ location: "https://us02web.zoom.us/j/8123456789?pwd=abc", conferenceData: null });
    expect(historyOf(id).at(-1)).toEqual(["meet_changed", "https://us02web.zoom.us/j/8123456789?pwd=abc"]);
    const email = world.emails.at(-1)!;
    expect(email.to).toBe("asha@example.com");
    expect(email.subject).toContain("New meeting link");
    expect(email.html).toContain("Join Zoom");
    expect(email.html).not.toContain("Join Google Meet");
  });

  it("changes a link without emailing when asked, and the same link changes nothing", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    await post(`/admin/bookings/${id}/meet`, { url: "https://meet.google.com/abc-defg-hij" }, "owner-token");
    const emails = world.emails.length;
    const body = (await (await put(`/admin/bookings/${id}/meet`, { url: "https://teams.microsoft.com/l/meetup-join/1", notify: false }, "owner-token")).json()) as OwnerActionResponse;
    expect(body.booking.meetUrl).toBe("https://teams.microsoft.com/l/meetup-join/1");
    // No calendar event (Google wasn't connected when confirmed): nothing to change there.
    expect(body.calendar).toBe("pasted");
    expect(world.emails.length).toBe(emails);
    const events = historyOf(id).length;
    await put(`/admin/bookings/${id}/meet`, { url: "https://teams.microsoft.com/l/meetup-join/1", notify: true }, "owner-token");
    expect(historyOf(id).length).toBe(events);
    expect(world.emails.length).toBe(emails);
  });

  it("the reminder names the platform of a changed link", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    await put(`/admin/bookings/${id}/meet`, { url: "https://whereby.com/siddhesh", notify: false }, "owner-token");
    clock = Date.parse(TUESDAY_10) - 23 * HOUR;
    await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" });
    const reminder = world.emails.find((email) => email.subject.startsWith("Reminder"));
    expect(reminder?.html).toContain("Join the meeting");
    expect(reminder?.html).toContain("https://whereby.com/siddhesh");
  });

  it("refuses a link that isn't https, a session not confirmed, and the client", async () => {
    const id = await bookAndPay();
    expect(await errorCode(await put(`/admin/bookings/${id}/meet`, { url: "https://zoom.us/j/1", notify: true }, "owner-token"))).toBe("not_confirmed");
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(await errorCode(await put(`/admin/bookings/${id}/meet`, { url: "ftp://zoom.us/j/1", notify: true }, "owner-token"))).toBe("bad_meet_link");
    expect((await put(`/admin/bookings/${id}/meet`, { url: "https://zoom.us/j/1", notify: true }, "client-token")).status).toBe(403);
  });

  it("gives a meeting link only to a confirmed session still to come", async () => {
    const id = await bookAndPay();
    expect(await errorCode(await post(`/admin/bookings/${id}/meet`, { url: "https://meet.google.com/abc-defg-hij" }, "owner-token"))).toBe("not_confirmed");
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    clock = Date.parse(TUESDAY_10) + 2 * HOUR;
    expect(await errorCode(await post(`/admin/bookings/${id}/meet`, { url: "https://meet.google.com/abc-defg-hij" }, "owner-token"))).toBe("ended");
    expect((await post(`/admin/bookings/${id}/meet`, {}, "client-token")).status).toBe(403);
  });

  it("declining before confirming releases the hold (no charge, no refund)", async () => {
    const id = await bookAndPay();
    const before = world.razorpay.length;
    const body = (await (await post(`/admin/bookings/${id}/decline`, { note: "I'm travelling that day." }, "owner-token")).json()) as OwnerActionResponse;
    expect(body.booking.status).toBe("declined");
    expect(world.razorpay).toHaveLength(before);
    expect(world.emails.at(-1)?.html).toContain("I&#39;m travelling that day.");
  });

  it("notes once when Razorpay gives back a payment that was never confirmed", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/decline`, {}, "owner-token");
    const event = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_TESTREL01", payment_id: "pay_TESTPAY01", amount: 329_900, status: "processed" } } } });
    for (let i = 0; i < 2; i += 1) await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(paymentRow(id)).toMatchObject({ status: "refunded", refunded_paise: 329_900 });
    expect(world.tables.refunds).toMatchObject([{ reason: "released", status: "processed" }]);
    expect(historyOf(id).map(([kind]) => kind)).toEqual(["payment_authorized", "declined", "payment_released"]);
  });

  it("can't confirm twice", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect((await post(`/admin/bookings/${id}/confirm`, {}, "owner-token")).status).toBe(409);
  });

  it("picks one of several requests for a time; another can't be confirmed there, and nothing is charged for trying", async () => {
    const asha = await bookAndPay();
    const second = await bookAndPay(undefined, ravi, "pay_TESTPAY02");
    expect((await post(`/admin/bookings/${asha}/confirm`, {}, "owner-token")).status).toBe(200);
    const refused = await post(`/admin/bookings/${second}/confirm`, {}, "owner-token");
    expect(refused.status).toBe(409);
    expect(await errorCode(refused)).toBe("time_taken");
    expect(world.razorpay.filter((call) => call.path.endsWith("/capture"))).toHaveLength(1);
    expect(bookingRow(second).status).toBe("awaiting_approval");
    expect(paymentRow(second).status).toBe("authorized");
  });

  it("warns the owner when a payment arrives for a time that's been confirmed since", async () => {
    const created = (await (await post("/bookings/order", order(ravi))).json()) as CreateOrderResponse;
    const asha = await bookAndPay(undefined, {}, "pay_TESTPAY05");
    await post(`/admin/bookings/${asha}/confirm`, {}, "owner-token");
    const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|pay_TESTPAY06`);
    await post("/bookings/verify", { bookingId: created.bookingId, result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTPAY06", razorpay_signature: signature } });
    expect(bookingRow(created.bookingId).status).toBe("awaiting_approval");
    expect(world.emails.at(-1)?.html).toContain("already confirmed for another session");
  });

  it("confirms a request at another time agreed with the client", async () => {
    await connectGoogle();
    const asha = await bookAndPay();
    const second = await bookAndPay(undefined, ravi, "pay_TESTPAY02");
    await post(`/admin/bookings/${asha}/confirm`, {}, "owner-token");

    const taken = await post(`/admin/bookings/${second}/confirm`, { startsAt: TUESDAY_10 }, "owner-token");
    expect(await errorCode(taken)).toBe("time_taken");
    expect(await errorCode(await post(`/admin/bookings/${second}/confirm`, { startsAt: "2026-11-02T01:00:00.000Z" }, "owner-token"))).toBe("in_past");
    expect(await errorCode(await post(`/admin/bookings/${second}/confirm`, { startsAt: "2026-11-03T06:40:00.000Z", endsAt: "2026-11-03T06:42:00.000Z" }, "owner-token"))).toBe("bad_length");
    expect(world.razorpay.filter((call) => call.path.endsWith("/capture"))).toHaveLength(1);

    // 12:10 pm isn't on the 30-minute grid, and 45 minutes isn't its length: Siddhesh may choose both.
    const tenPast = "2026-11-03T06:40:00.000Z";
    const body = (await (await post(`/admin/bookings/${second}/confirm`, { startsAt: tenPast, endsAt: "2026-11-03T07:25:00.000Z" }, "owner-token")).json()) as OwnerActionResponse;
    expect(body.booking).toMatchObject({ status: "confirmed", startsAt: tenPast, endsAt: "2026-11-03T07:25:00.000Z" });
    expect(world.google.filter((call) => call.url.includes("/events?")).at(-1)?.body).toMatchObject({ start: { dateTime: tenPast }, end: { dateTime: "2026-11-03T07:25:00.000Z" } });
    expect(world.emails.at(-1)).toMatchObject({ to: "ravi@example.com", key: `confirmed-${second}` });
    expect(world.emails.at(-1)?.html).toContain("you first asked for");
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "confirmed_new_time", note: TUESDAY_10 });
  });

  it("lists the times a booking can move to: no minimum notice, its own time free, confirmed sessions taken", async () => {
    await connectGoogle();
    const asha = await bookAndPay();
    const second = await bookAndPay(undefined, { ...ravi, startsAt: "2026-11-03T06:30:00.000Z" }, "pay_TESTPAY02");
    await post(`/admin/bookings/${asha}/confirm`, {}, "owner-token");
    await post(`/admin/bookings/${second}/confirm`, {}, "owner-token");
    // Google has Asha's session as its event, Ravi's as busy, plus 5–6 pm.
    world.settings.calendarEvents = [
      { id: "event-1", summary: "Asha", start: { dateTime: "2026-11-03T04:30:00Z" }, end: { dateTime: "2026-11-03T04:55:00Z" }, extendedProperties: { private: { vidhilikhit: "session" } } },
    ];
    world.settings.calendarBusy = [
      { start: "2026-11-03T06:30:00Z", end: "2026-11-03T06:55:00Z" },
      { start: "2026-11-03T11:30:00Z", end: "2026-11-03T12:30:00Z" },
    ];
    const response = await app.request(`/api/admin/bookings/${asha}/times`, { headers: { Authorization: "Bearer owner-token" } });
    const days = ((await response.json()) as OwnerTimesResponse).days;
    const tuesday = days.find((day) => day.date === "2026-11-03")!.slots;
    expect(tuesday).toContain(TUESDAY_10); // its own time
    expect(tuesday).not.toContain("2026-11-03T06:30:00.000Z"); // Ravi's session
    expect(tuesday).not.toContain("2026-11-03T11:30:00.000Z"); // busy in Google
    expect(days.find((day) => day.date === "2026-11-02")!.slots).toContain("2026-11-02T04:30:00.000Z"); // today 10:00: no notice needed
    expect(await slotsOn("2026-11-02")).not.toContain("2026-11-02T04:30:00.000Z"); // clients need 6 hours
    expect((await app.request(`/api/admin/bookings/${asha}/times`, { headers: { Authorization: "Bearer client-token" } })).status).toBe(403);
  });

  it("reschedules a confirmed session: new time, calendar event moved, client told", async () => {
    await connectGoogle();
    const id = await bookAndPay();
    expect(await errorCode(await post(`/admin/bookings/${id}/reschedule`, { startsAt: "2026-11-04T04:30:00.000Z" }, "owner-token"))).toBe("not_confirmed");
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");

    const wednesday = "2026-11-04T04:30:00.000Z";
    const body = (await (await post(`/admin/bookings/${id}/reschedule`, { startsAt: wednesday }, "owner-token")).json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "moved", booking: { status: "confirmed", startsAt: wednesday, meetUrl: "https://meet.google.com/abc-defg-hij" } });
    const patch = world.google.find((call) => call.url.includes("/events/event-1?sendUpdates=all"));
    expect(patch?.body).toMatchObject({ start: { dateTime: wednesday } });
    expect(world.emails.at(-1)).toMatchObject({ to: "asha@example.com" });
    expect(world.emails.at(-1)?.subject).toContain("New time");
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "rescheduled", note: TUESDAY_10 });
    expect(await slotsOn("2026-11-03")).toContain(TUESDAY_10); // the old time is free again
  });

  it("moves a session to any time that doesn't clash, and changes its length", async () => {
    await connectGoogle();
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const reschedule = (body: object) => post(`/admin/bookings/${id}/reschedule`, body, "owner-token");

    // 10:15 isn't on the 30-minute grid; Siddhesh may choose it anyway.
    const quarterPast = "2026-11-03T04:45:00.000Z";
    const moved = (await (await reschedule({ startsAt: quarterPast })).json()) as OwnerActionResponse;
    expect(moved.booking).toMatchObject({ startsAt: quarterPast, endsAt: "2026-11-03T05:10:00.000Z" }); // the length kept
    expect(world.emails.at(-1)?.subject).toContain("New time");

    // Only longer: no email (the invitation updates), its own history line.
    const emails = world.emails.length;
    const longer = (await (await reschedule({ startsAt: quarterPast, endsAt: "2026-11-03T05:30:00.000Z" })).json()) as OwnerActionResponse;
    expect(longer).toMatchObject({ calendar: "moved", booking: { startsAt: quarterPast, endsAt: "2026-11-03T05:30:00.000Z" } });
    expect(world.google.at(-1)?.body).toMatchObject({ start: { dateTime: quarterPast }, end: { dateTime: "2026-11-03T05:30:00.000Z" } });
    expect(world.emails).toHaveLength(emails);
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "resized", note: "2026-11-03T05:10:00.000Z" });

    expect(await errorCode(await reschedule({ startsAt: quarterPast, endsAt: "2026-11-03T04:47:00.000Z" }))).toBe("bad_length");
    expect(await errorCode(await reschedule({ startsAt: "2026-11-02T01:00:00.000Z" }))).toBe("in_past");

    // Another confirmed session (with its break) can't be overlapped.
    const ravis = await bookAndPay(undefined, { ...ravi, startsAt: "2026-11-03T06:30:00.000Z" }, "pay_TESTPAY02");
    await post(`/admin/bookings/${ravis}/confirm`, {}, "owner-token");
    expect(await errorCode(await reschedule({ startsAt: quarterPast, endsAt: "2026-11-03T06:35:00.000Z" }))).toBe("time_taken");

    // While it runs, only its end can change.
    clock = Date.parse(quarterPast) + 10 * 60_000;
    expect(await errorCode(await reschedule({ startsAt: "2026-11-03T05:00:00.000Z" }))).toBe("started");
    const running = (await (await reschedule({ startsAt: quarterPast, endsAt: "2026-11-03T05:45:00.000Z" })).json()) as OwnerActionResponse;
    expect(running.booking.endsAt).toBe("2026-11-03T05:45:00.000Z");
  });

  it("cancels a confirmed session with a full refund, settled when Razorpay's webhook says so", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    world.settings.refundStatus = "pending";
    const body = (await (await post(`/admin/bookings/${id}/decline`, {}, "owner-token")).json()) as OwnerActionResponse;
    expect(body.booking.status).toBe("refund_pending");

    const refund = world.tables.refunds![0]!;
    const event = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: refund.provider_refund_id, payment_id: "pay_TESTPAY01", amount: 329_900, status: "processed" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(bookingRow(id).status).toBe("refunded");
    expect(paymentRow(id)).toMatchObject({ status: "refunded", refunded_paise: 329_900 });
  });
});

describe("how a payment ended (the client's payment check)", () => {
  const ordered = async () => (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
  const check = async (id: string) => (await (await app.request(`/api/bookings/${id}/payment`)).json()) as PaymentCheckResponse;
  const webhook = async (body: object) => {
    const event = JSON.stringify(body);
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
  };

  it("finds a payment Razorpay holds even when neither Checkout's handler nor the webhook arrived", async () => {
    const created = await ordered();
    expect(await check(created.bookingId)).toMatchObject({ state: "pending", booking: { status: "held" } });
    world.settings.orderPayments[created.checkout.orderId] = [
      { id: "pay_TESTFAIL1", status: "failed", error_description: "Payment was declined by the bank.", created_at: 1 },
      { id: "pay_TESTGOOD1", status: "authorized", method: "upi", created_at: 2 },
    ];
    const body = await check(created.bookingId);
    expect(body).toMatchObject({ state: "paid", booking: { status: "awaiting_approval", payment: { status: "authorized" } } });
    expect(paymentRow(created.bookingId)).toMatchObject({ provider_payment_id: "pay_TESTGOOD1", method: "upi" });
    expect(world.emails.map((email) => email.to)).toEqual(["asha@example.com", "owner@example.com"]);
    // Asked again (or the webhook arrives late): nothing happens twice.
    await check(created.bookingId);
    expect(world.emails).toHaveLength(2);
  });

  it("says failed, with Razorpay's reason, once no attempt is still going", async () => {
    const created = await ordered();
    world.settings.orderPayments[created.checkout.orderId] = [
      { id: "pay_TESTFAIL1", status: "failed", error_description: "Payment was declined by the bank.", created_at: 1 },
      { id: "pay_TESTWAIT1", status: "created", created_at: 2 },
    ];
    expect((await check(created.bookingId)).state).toBe("pending");
    world.settings.orderPayments[created.checkout.orderId] = [
      { id: "pay_TESTFAIL1", status: "failed", error_description: "Payment was declined by the bank.", created_at: 1 },
      { id: "pay_TESTFAIL2", status: "failed", error_description: "The UPI request expired.", created_at: 2 },
    ];
    const body = await check(created.bookingId);
    expect(body).toMatchObject({ state: "failed", booking: { status: "held", payment: { status: "failed", failureReason: "The UPI request expired." } } });
    expect(paymentRow(created.bookingId)).toMatchObject({ provider_payment_id: "pay_TESTFAIL2", failed_at: new Date(clock).toISOString() });
    expect(world.emails).toHaveLength(0);
  });

  it("records the webhook's failure reason, and a later success still counts", async () => {
    const created = await ordered();
    await webhook({ event: "payment.failed", payload: { payment: { entity: { id: "pay_TESTFAIL1", order_id: created.checkout.orderId, error_description: "Card declined." } } } });
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "failed", failure_reason: "Card declined." });
    expect((await check(created.bookingId)).state).toBe("failed");
    await webhook({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTGOOD1", order_id: created.checkout.orderId, method: "card" } } } });
    expect(await check(created.bookingId)).toMatchObject({ state: "paid", booking: { status: "awaiting_approval" } });
  });

  it("notes each failed attempt once in the history, with the reason, then the success", async () => {
    const created = await ordered();
    const failed = (id: string, reason: string) => ({ event: "payment.failed", payload: { payment: { entity: { id, order_id: created.checkout.orderId, error_description: reason } } } });
    await webhook(failed("pay_TESTFAIL1", "Card declined."));
    // The payment check sees the same attempt; the webhook may come twice.
    world.settings.orderPayments[created.checkout.orderId] = [{ id: "pay_TESTFAIL1", status: "failed", error_description: "Card declined.", created_at: 1 }];
    await check(created.bookingId);
    await webhook(failed("pay_TESTFAIL1", "Card declined."));
    await webhook(failed("pay_TESTFAIL2", "The UPI request expired."));
    await webhook({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTGOOD1", order_id: created.checkout.orderId, method: "upi" } } } });
    await webhook(failed("pay_TESTFAIL3", "Too late."));
    expect(historyOf(created.bookingId)).toEqual([
      ["payment_failed", "Card declined."],
      ["payment_failed", "The UPI request expired."],
      ["payment_authorized", "pay_TESTGOOD1"],
    ]);
  });

  it("stops asking Razorpay about old bookings, and doesn't fail the check when Razorpay is down", async () => {
    const created = await ordered();
    world.settings.razorpayDown = true;
    expect((await check(created.bookingId)).state).toBe("pending");
    world.settings.razorpayDown = false;
    clock += 3 * 24 * HOUR;
    const calls = world.razorpay.length;
    await check(created.bookingId);
    expect(world.razorpay).toHaveLength(calls);
    expect((await app.request("/api/bookings/00000000-0000-4000-8000-000000000000/payment")).status).toBe(404);
  });
});

describe("payment gateways", () => {
  const webhook = async (body: object) => {
    const event = JSON.stringify(body);
    return post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
  };

  it("records which gateway each payment was made with", async () => {
    const id = await bookAndPay();
    expect(paymentRow(id)).toMatchObject({ provider: "razorpay", provider_payment_id: "pay_TESTPAY01", status: "authorized" });
  });

  it("treats a payment charged at once (a gateway that can't hold) as paid, and refunds it in full if declined", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    await webhook({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TESTNOHOLD", order_id: created.checkout.orderId, method: "upi" } } } });
    expect(bookingRow(created.bookingId).status).toBe("awaiting_approval");
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "captured", provider_payment_id: "pay_TESTNOHOLD" });

    await post(`/admin/bookings/${created.bookingId}/decline`, { note: "" }, "owner-token");
    expect(bookingRow(created.bookingId).status).toBe("declined");
    expect(world.razorpay.at(-1)).toMatchObject({ path: "/v1/payments/pay_TESTNOHOLD/refund", body: { amount: 329_900 } });
  });

  it("confirms a payment charged at once without charging it again", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    await webhook({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TESTNOHOLD", order_id: created.checkout.orderId } } } });
    const response = await post(`/admin/bookings/${created.bookingId}/confirm`, {}, "owner-token");
    expect(response.status).toBe(200);
    expect(bookingRow(created.bookingId).status).toBe("confirmed");
    expect(world.razorpay.some((call) => call.path.endsWith("/capture"))).toBe(false);
  });

  it("turns payments off for a gateway it doesn't know, and refuses webhooks for one", async () => {
    const unknown = createApp({ ...env, paymentProvider: "paypal" }, world.fetcher, () => clock);
    expect((await unknown.request("/api/bookings/availability?service=career-consultation")).status).toBe(503);
    const link = await unknown.request("/api/admin/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer owner-token" },
      body: JSON.stringify({ service: "career-consultation", startsAt: TUESDAY_10, locale: "en", contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" }, details: {}, payment: { kind: "link", amountPaise: 219900, payBy: new Date(clock + 3 * HOUR).toISOString() }, notify: false }),
    });
    expect(link.status).toBe(503);
    expect((await post("/webhooks/paypal", "{}")).status).toBe(404);
  });
});

describe("refunds by an owner", () => {
  const refund = (id: string, body: Partial<RefundRequest>, token = "owner-token") =>
    post(`/admin/bookings/${id}/refund`, { amountPaise: 329_900, cancel: false, notify: true, ...body }, token);
  const confirmedSession = async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    return id;
  };

  it("cancels a session with part of the money back, the calendar event removed, and the client told", async () => {
    await connectGoogle();
    const id = await confirmedSession();
    const body = (await (await refund(id, { amountPaise: 150_000, cancel: true, note: "Siddhesh is travelling." })).json()) as OwnerActionResponse;
    expect(body.booking).toMatchObject({ status: "refunded", payment: { status: "captured", refundedPaise: 150_000 } });
    expect(world.razorpay.at(-1)).toMatchObject({ path: "/v1/payments/pay_TESTPAY01/refund", body: { amount: 150_000 } });
    expect(world.google.some((call) => call.url.includes("/events/event-1"))).toBe(true);
    expect(world.tables.booking_events!.filter((event) => event.booking_id === id).map((event) => event.kind)).toContain("cancelled_by_owner");
    const email = world.emails.at(-1)!;
    expect(email.html).toContain("₹1,500 of your payment is being refunded");
    expect(email.html).toContain("Siddhesh is travelling.");
  });

  it("cancels without a refund when the owner chooses nothing back", async () => {
    const id = await confirmedSession();
    const before = world.razorpay.length;
    const body = (await (await refund(id, { amountPaise: 0, cancel: true })).json()) as OwnerActionResponse;
    expect(body.booking.status).toBe("cancelled");
    expect(world.razorpay).toHaveLength(before);
    expect(world.emails.at(-1)?.html).toContain("include a refund. Please message Siddhesh");
  });

  it("refunds a finished session without changing it, never more than what's left", async () => {
    const id = await confirmedSession();
    bookingRow(id).status = "completed";
    world.settings.refundStatus = "pending";
    const first = (await (await refund(id, { amountPaise: 100_000, note: "Thank you for your patience." })).json()) as OwnerActionResponse;
    expect(first.booking.status).toBe("completed");
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "refunded_by_owner", note: "Thank you for your patience." });
    expect(world.emails.at(-1)).toMatchObject({ subject: "Refund on its way: Career Consultation" });
    expect(world.emails.at(-1)?.html).toContain("₹1,000");
    // The pending ₹1,000 counts: ₹2,299 is left, not ₹3,299.
    expect(await errorCode(await refund(id, { amountPaise: 230_000 }))).toBe("too_much");
    expect(await errorCode(await refund(id, { amountPaise: 50 }))).toBe("too_little");
    expect((await refund(id, { amountPaise: 229_900, notify: false })).status).toBe(200);
    expect(world.emails.filter((email) => email.subject.startsWith("Refund on its way"))).toHaveLength(1);
  });

  it("only charged online payments, and only sessions still to come can be cancelled", async () => {
    const request = await bookAndPay();
    expect(await errorCode(await refund(request, {}))).toBe("not_refundable");
    const id = await confirmedSession().catch(() => "");
    expect(id).not.toBe("");
    clock = Date.parse(TUESDAY_10) + HOUR;
    expect(await errorCode(await refund(id, { cancel: true }))).toBe("cannot_cancel");
  });
});

describe("refunds by hand", () => {
  const refund = (id: string, body: Partial<RefundRequest>, token = "owner-token") =>
    post(`/admin/bookings/${id}/refund`, { amountPaise: 329_900, cancel: false, notify: true, ...body }, token);
  const byHand = (id: string, body: Partial<RefundByHandRequest> = {}, token = "owner-token") =>
    post(`/admin/bookings/${id}/refunds`, { amountPaise: 329_900, via: "gateway", reference: "T2611021234", refundedOn: "2026-11-02", notify: true, ...body }, token);
  const send = (method: "PATCH" | "DELETE", path: string, body?: unknown, token = "owner-token") =>
    app.request(`/api${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const refundsOf = (id: string) => world.tables.refunds!.filter((row) => row.booking_id === id);
  const owedOf = (id: string) => refundsOf(id).find((row) => row.status === "owed");
  const byHandOf = (id: string) => refundsOf(id).filter((row) => row.by_hand && row.status === "processed");
  const kinds = (id: string) => world.tables.booking_events!.filter((event) => event.booking_id === id).map((event) => event.kind);
  const confirmedSession = async (token?: string) => {
    const id = await bookAndPay(token);
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    return id;
  };
  /** A confirmed session cancelled by the owner while the gateway takes no refunds (PhonePe for some accounts): ₹3,299 owed. */
  const owedSession = async () => {
    const id = await confirmedSession();
    world.settings.razorpayDown = true;
    const body = (await (await refund(id, { cancel: true, note: "Siddhesh is travelling." })).json()) as OwnerActionResponse;
    world.settings.razorpayDown = false;
    return { id, body };
  };

  beforeEach(() => {
    world.tables.admin_emails![0]!.name = "Siddhesh";
    world.tables.profiles!.push({ id: "user-owner", email: "owner@example.com", locale: "en" });
  });

  it("a gateway that won't refund: the session is cancelled anyway, the refund is owed by hand, and the owners are told", async () => {
    const { id, body } = await owedSession();
    expect(body.refund).toBe("by_hand");
    // The client sees it on its way.
    expect(body.booking).toMatchObject({ status: "refund_pending", payment: { status: "captured", refundedPaise: 0, refundingPaise: 329_900 } });
    expect(owedOf(id)).toMatchObject({ amount_paise: 329_900, status: "owed", by_hand: true, reason: "owner_cancelled" });
    expect(kinds(id)).toEqual(expect.arrayContaining(["cancelled_by_owner", "refund_owed"]));
    const task = world.emails.find((email) => email.subject === "To refund by hand: Asha Patil, ₹3,299");
    expect(task?.to).toBe("owner@example.com");
    expect(task?.html).toContain("Mark as refunded");
    expect(task?.html).toContain("pay_TESTPAY01");
    // The client was told the session is cancelled with the refund.
    expect(world.emails.some((email) => email.to === "asha@example.com" && email.html.includes("Siddhesh is travelling."))).toBe(true);
  });

  it("marking it refunded settles it: the booking is refunded, the history says who and how, and the client is emailed", async () => {
    const { id } = await owedSession();
    const body = (await (await byHand(id)).json()) as BookingResponse;
    expect(body.booking).toMatchObject({ status: "refunded", payment: { status: "refunded", refundedPaise: 329_900, refundingPaise: 0 } });
    expect(owedOf(id)).toBeUndefined();
    expect(byHandOf(id)).toEqual([
      expect.objectContaining({ amount_paise: 329_900, owed_paise: 329_900, via: "gateway", reference: "T2611021234", refunded_on: "2026-11-02", by_user: "user-owner", by_name: "Siddhesh", reason: "owner_cancelled" }),
    ]);
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "refund_by_hand", from_status: "refund_pending", to_status: "refunded", note: "₹3,299 · sent 2 Nov 2026 · on the gateway · ref T2611021234 · by Siddhesh" });
    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "asha@example.com", subject: "Refund sent: Career Consultation" });
    expect(email.html).toContain("T2611021234");
    expect(email.html).toContain("5–7 working days");
  });

  it("part now and the rest later; removing one puts it back on the task; never more than was paid", async () => {
    const { id } = await owedSession();
    const first = (await (await byHand(id, { amountPaise: 100_000, notify: false })).json()) as BookingResponse;
    // ₹2,299 still owed: the booking still waits for its refund.
    expect(first.booking).toMatchObject({ status: "refund_pending", payment: { refundedPaise: 100_000, refundingPaise: 229_900 } });
    expect(owedOf(id)?.amount_paise).toBe(229_900);
    expect(await errorCode(await byHand(id, { amountPaise: 229_901 }))).toBe("too_much");
    const part = byHandOf(id)[0]!;
    // Corrected to the full amount: the task is settled.
    expect((await send("PATCH", `/admin/refunds/${String(part.id)}`, { amountPaise: 329_900, via: "upi", reference: "412345678901", refundedOn: "2026-11-02", notify: false })).status).toBe(200);
    expect(owedOf(id)).toBeUndefined();
    expect(bookingRow(id).status).toBe("refunded");
    expect(paymentRow(id)).toMatchObject({ status: "refunded", refunded_paise: 329_900 });
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "refund_by_hand_changed", note: "₹1,000 → ₹3,299 · on the gateway → by UPI · ref T2611021234 → 412345678901 · by Siddhesh" });
    expect(await errorCode(await send("PATCH", `/admin/refunds/${String(part.id)}`, { amountPaise: 330_000, refundedOn: "2026-11-02", notify: false }))).toBe("too_much");
    expect(await errorCode(await send("PATCH", `/admin/refunds/${String(part.id)}`, { amountPaise: 329_900, refundedOn: "2026-11-03", notify: false }))).toBe("bad_day");
    // No email for the edits: notify was off.
    expect(world.emails.filter((email) => email.subject.startsWith("Refund sent"))).toHaveLength(0);
    // Removed (recorded by mistake): owed again, and the booking waits again.
    expect((await send("DELETE", `/admin/refunds/${String(part.id)}`)).status).toBe(200);
    expect(owedOf(id)?.amount_paise).toBe(329_900);
    expect(bookingRow(id).status).toBe("refund_pending");
    expect(paymentRow(id)).toMatchObject({ status: "captured", refunded_paise: 0 });
    expect(kinds(id).at(-1)).toBe("refund_by_hand_removed");
  });

  it("a refund that isn't owed after all is cleared, with why, and the session stays cancelled", async () => {
    const { id } = await owedSession();
    const owed = owedOf(id)!;
    expect((await post(`/admin/refunds/${String(owed.id)}/not-owed`, { note: "Took another time instead" }, "owner-token")).status).toBe(200);
    expect(owedOf(id)).toBeUndefined();
    expect(bookingRow(id).status).toBe("cancelled");
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ kind: "refund_not_owed", to_status: "cancelled", note: "₹3,299 · Took another time instead · by Siddhesh" });
    expect((await post(`/admin/refunds/${String(owed.id)}/not-owed`, { note: "again" }, "owner-token")).status).toBe(404);
  });

  it("a client's cancellation and a decline go ahead when the gateway won't refund", async () => {
    const mine = await confirmedSession("client-token");
    world.settings.razorpayDown = true;
    const cancelled = (await (await post(`/bookings/${mine}/cancel`, {}, "client-token")).json()) as CancelBookingResponse;
    expect(cancelled.booking).toMatchObject({ status: "refund_pending", payment: { refundingPaise: 329_900 } });
    expect(owedOf(mine)).toMatchObject({ amount_paise: 329_900, reason: "client_cancelled" });
    world.settings.razorpayDown = false;
    const other = await confirmedSession(undefined);
    bookingRow(other).starts_at = "2026-11-04T04:30:00.000Z";
    world.settings.razorpayDown = true;
    const declined = (await (await post(`/admin/bookings/${other}/decline`, { note: "Sorry" }, "owner-token")).json()) as OwnerActionResponse;
    expect(declined.booking.status).toBe("refund_pending");
    expect(owedOf(other)).toMatchObject({ amount_paise: 329_900, reason: "declined" });
  });

  it("a refund the gateway fails is owed by hand too; one stuck on its way can be marked done", async () => {
    const id = await confirmedSession();
    bookingRow(id).status = "completed";
    world.settings.refundStatus = "failed";
    const failed = (await (await refund(id, { amountPaise: 50_000 })).json()) as OwnerActionResponse;
    expect(failed.refund).toBe("by_hand");
    expect(owedOf(id)?.amount_paise).toBe(50_000);
    expect(kinds(id)).toEqual(expect.arrayContaining(["refund_failed", "refund_owed"]));
    // Trying the same refund again owes nothing more; it goes through this time but stays on its way.
    world.settings.refundStatus = "pending";
    const again = (await (await refund(id, { amountPaise: 50_000 })).json()) as OwnerActionResponse;
    expect(again.refund).toBe("started");
    expect(owedOf(id)).toBeUndefined();
    const stuck = refundsOf(id).find((row) => row.status === "pending")!;
    expect(await errorCode(await byHand(id, { amountPaise: 40_000, replaces: String(stuck.id) }))).toBe("bad_amount");
    const marked = (await (await byHand(id, { amountPaise: 50_000, replaces: String(stuck.id), notify: false })).json()) as BookingResponse;
    expect(marked.booking.payment).toMatchObject({ refundedPaise: 50_000, refundingPaise: 0 });
    expect(stuck).toMatchObject({ status: "failed", replaced_by_hand: true });
    expect(byHandOf(id)).toEqual([expect.objectContaining({ amount_paise: 50_000, owed_paise: 50_000 })]);
  });

  it("a booking paid directly is refunded by hand, and the client's page shows it", async () => {
    const made = (await (
      await post(
        "/admin/bookings",
        { service: "career-consultation", startsAt: TUESDAY_10, locale: "en", contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" }, details: {}, payment: { kind: "outside", amountPaise: 150_000 }, notify: false },
        "owner-token",
      )
    ).json()) as CreateOwnerBookingResponse;
    const id = made.booking.id;
    const body = (await (await byHand(id, { amountPaise: 50_000, via: "upi", reference: undefined, notify: true })).json()) as BookingResponse;
    expect(body.booking).toMatchObject({ paidBy: "outside", directRefundedPaise: 50_000, payment: null });
    expect(byHandOf(id)).toEqual([expect.objectContaining({ payment_id: null, amount_paise: 50_000, via: "upi", reference: null, owed_paise: 0, reason: "owner_refund" })]);
    expect(await errorCode(await byHand(id, { amountPaise: 100_001 }))).toBe("too_much");
    expect(world.emails.at(-1)).toMatchObject({ subject: "Refund sent: Career Consultation" });
    expect(world.emails.at(-1)?.html).not.toContain("give your bank the reference");
  });

  it("a plan paid for is refunded by hand and can end with it; a gift can't be", async () => {
    world.tables.subscription_plans!.push({
      id: "0000000a-0000-4000-8000-00000000000a",
      name: { en: "Gold plan" },
      description: null,
      ribbon: null,
      price_paise: 999_900,
      validity_count: 6,
      validity_unit: "months",
      lines: [{ id: "career", services: ["career-consultation"], credits: 2 }],
      shown: true,
      active: true,
      archived_at: null,
    });
    const give = async (payment: AssignSubscriptionRequest["payment"]) =>
      (
        (await (
          await post(
            "/admin/subscriptions",
            { email: "asha@example.com", name: "Asha Patil", planId: "0000000a-0000-4000-8000-00000000000a", startDate: "2026-11-02", payment, notify: false } satisfies AssignSubscriptionRequest,
            "owner-token",
          )
        ).json()) as AssignSubscriptionResponse
      ).subscriptionId;
    const paid = await give({ kind: "outside", amountPaise: 999_900 });
    const planRefund = (id: string, body: Partial<RefundByHandRequest>) =>
      post(`/admin/subscriptions/${id}/refunds`, { amountPaise: 999_900, via: "bank_transfer", reference: "IMPS1", refundedOn: "2026-11-02", notify: true, ...body }, "owner-token");
    expect((await planRefund(paid, { cancelPlan: true })).status).toBe(200);
    expect(world.tables.client_subscriptions!.find((row) => row.id === paid)).toMatchObject({ status: "cancelled" });
    expect(world.tables.subscription_events!.filter((event) => event.subscription_id === paid).map((event) => [event.kind, event.by_name])).toEqual([
      ["granted", expect.anything()],
      ["refunded", "Siddhesh"],
      ["cancelled", "Siddhesh"],
    ]);
    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "asha@example.com", subject: "Refund sent: Gold plan" });
    expect(email.html).toContain("has ended");
    expect(await errorCode(await planRefund(paid, { amountPaise: 100 }))).toBe("too_much");
    const refundRow = world.tables.refunds!.find((row) => row.subscription_id === paid)!;
    // Corrected, then removed: in the plan's history.
    expect((await send("PATCH", `/admin/refunds/${String(refundRow.id)}`, { amountPaise: 500_000, refundedOn: "2026-11-01", notify: false })).status).toBe(200);
    expect((await send("DELETE", `/admin/refunds/${String(refundRow.id)}`)).status).toBe(200);
    expect(world.tables.subscription_events!.filter((event) => event.subscription_id === paid).map((event) => event.kind).slice(-2)).toEqual(["refund_changed", "refund_removed"]);
    const gift = await give({ kind: "free" });
    expect(await errorCode(await planRefund(gift, {}))).toBe("not_refundable");
  });

  it("is for owners only, and needs a real day", async () => {
    const { id } = await owedSession();
    expect((await byHand(id, {}, "team-token")).status).toBe(403);
    expect((await post(`/admin/subscriptions/${id}/refunds`, {}, "team-token")).status).toBe(403);
    expect((await send("DELETE", `/admin/refunds/${id}`, undefined, "team-token")).status).toBe(403);
    expect((await post(`/admin/refunds/${id}/not-owed`, { note: "x" }, "team-token")).status).toBe(403);
    expect(await errorCode(await byHand(id, { refundedOn: "2026-11-03" }))).toBe("bad_day");
    expect(await errorCode(await byHand(id, { refundedOn: "02/11/2026" }))).toBe("bad_request");
    expect(await errorCode(await byHand(id, { amountPaise: 50 }))).toBe("bad_request");
  });
});

describe("an owner updates a client's details", () => {
  const update = (body: object, token = "owner-token") =>
    post("/admin/clients", { email: "asha@example.com", name: "Asha P. Patil", phone: "+919811111111", locale: "mr", ...body }, token);

  it("saves the name, WhatsApp number and language on every booking of theirs, noted in each history", async () => {
    const first = await bookAndPay();
    const second = await bookAndPay(undefined, { startsAt: "2026-11-03T05:30:00.000Z" }, "pay_TESTPAY02");
    const other = await bookAndPay(undefined, ravi, "pay_TESTPAY03");
    const response = await update({});
    expect(await response.json()).toEqual({ ok: true, email: "asha@example.com", bookings: 2 });
    for (const id of [first, second]) {
      expect(bookingRow(id)).toMatchObject({ contact_name: "Asha P. Patil", contact_phone: "+919811111111", locale: "mr" });
      expect(world.tables.booking_events!.filter((event) => event.booking_id === id).at(-1)).toMatchObject({ kind: "contact_updated" });
    }
    expect(bookingRow(other).contact_name).toBe("Ravi Deshmukh");
  });

  it("moves bookings and team notes to a corrected email, into its account when it has one", async () => {
    const id = await bookAndPay();
    bookingRow(id).user_id = "user-client";
    world.tables.team_notes!.push({ id: "n1", client_email: "asha@example.com", body: "Prefers evenings" });
    world.tables.profiles!.push({ id: "user-asha2", email: "asha.patil@example.com" });
    const body = (await (await update({ newEmail: "Asha.Patil@Example.com" })).json()) as { email: string };
    expect(body.email).toBe("asha.patil@example.com");
    expect(bookingRow(id)).toMatchObject({ contact_email: "asha.patil@example.com", user_id: "user-asha2" });
    expect(world.tables.team_notes![0]).toMatchObject({ client_email: "asha.patil@example.com" });
    // No account for this one: the booking waits for that email to sign in.
    await update({ email: "asha.patil@example.com", newEmail: "asha.new@example.com" });
    expect(bookingRow(id)).toMatchObject({ contact_email: "asha.new@example.com", user_id: null });
  });

  it("is for owners only, needs a real client and sensible details", async () => {
    await bookAndPay();
    expect(await errorCode(await update({}, "team-token"))).toBe("owner_only");
    expect(await errorCode(await update({ email: "nobody@example.com" }))).toBe("not_found");
    expect(await errorCode(await update({ name: " " }))).toBe("bad_request");
    expect(await errorCode(await update({ phone: "98765" }))).toBe("bad_request");
    expect(bookingRow(world.tables.bookings![0]!.id as string).contact_name).toBe("Asha Patil");
  });

  /** An account the team made for a client added by hand, nobody signed in to it yet. */
  const madeByTeam = (email: string, id = "acct-asha") => {
    world.authAccounts.push({ id, email, last_sign_in_at: null });
    world.tables.profiles!.push({ id, email, full_name: "Asha", phone: "", locale: "en", added_by: "user-owner", added_at: "2026-10-01T00:00:00.000Z", created_at: "2026-10-01T00:00:00.000Z" });
  };

  it("corrects the client's profile too: their one record, which they see on their account page", async () => {
    const id = await bookAndPay();
    world.tables.profiles!.push({ id: "user-asha", email: "asha@example.com", full_name: "Asha", phone: "", locale: "en" });
    await update({});
    expect(world.tables.profiles!.find((row) => row.id === "user-asha")).toMatchObject({ full_name: "Asha P. Patil", phone: "+919811111111", locale: "mr" });
    expect(bookingRow(id)).toMatchObject({ contact_name: "Asha P. Patil" });
  });

  it("edits a client added by hand who hasn't booked, and moves their unused account, plans and notes to a corrected email", async () => {
    madeByTeam("asha@example.com");
    world.tables.client_subscriptions!.push({ id: "s1", email: "asha@example.com", contact_name: "Asha", status: "active" });
    world.tables.team_notes!.push({ id: "n1", client_email: "asha@example.com", body: "Met at the temple" });
    const response = await update({ newEmail: "asha.patil@example.com" });
    expect(await response.json()).toEqual({ ok: true, email: "asha.patil@example.com", bookings: 0 });
    // The same account, now signing in with the corrected email.
    expect(world.authAccounts).toEqual([expect.objectContaining({ id: "acct-asha", email: "asha.patil@example.com" })]);
    expect(world.tables.profiles).toEqual([
      expect.objectContaining({ id: "acct-asha", email: "asha.patil@example.com", full_name: "Asha P. Patil", phone: "+919811111111", locale: "mr" }),
    ]);
    expect(world.tables.client_subscriptions![0]).toMatchObject({ email: "asha.patil@example.com" });
    expect(world.tables.team_notes![0]).toMatchObject({ client_email: "asha.patil@example.com" });
  });

  it("a corrected email with its own account keeps that one, and the unused one goes", async () => {
    madeByTeam("asha@example.com");
    world.tables.profiles!.push({ id: "user-asha2", email: "asha.patil@example.com", full_name: "Asha Patil", phone: "", locale: "hi" });
    await update({ newEmail: "asha.patil@example.com" });
    expect(world.authAccounts).toEqual([]);
    expect(world.tables.profiles).toEqual([expect.objectContaining({ id: "user-asha2", email: "asha.patil@example.com", full_name: "Asha P. Patil", locale: "mr" })]);
  });

  it("never changes the email a client signs in with: their bookings move, their account stays", async () => {
    const id = await bookAndPay();
    world.tables.profiles!.push({ id: "user-asha", email: "asha@example.com", full_name: "Asha", phone: "", locale: "en" });
    bookingRow(id).user_id = "user-asha";
    await update({ newEmail: "asha.new@example.com" });
    expect(world.tables.profiles).toEqual([expect.objectContaining({ id: "user-asha", email: "asha@example.com", full_name: "Asha" })]);
    expect(bookingRow(id)).toMatchObject({ contact_email: "asha.new@example.com", user_id: null });
  });

  it("a client who only has a plan gets an account with the corrected details", async () => {
    world.tables.client_subscriptions!.push({ id: "s1", email: "asha@example.com", contact_name: "Asha", status: "active" });
    expect((await update({})).status).toBe(200);
    expect(addedProfiles()).toEqual([
      expect.objectContaining({ email: "asha@example.com", full_name: "Asha P. Patil", phone: "+919811111111", locale: "mr", added_by: "user-owner" }),
    ]);
    expect(world.authAccounts).toEqual([expect.objectContaining({ email: "asha@example.com", last_sign_in_at: null })]);
  });
});

describe("adding a client", () => {
  const added = (overrides: Partial<AddClientRequest> = {}): AddClientRequest => ({
    name: "Meera Joshi",
    email: "Meera@Example.com",
    phone: "+919800000001",
    locale: "mr",
    gender: "female",
    birth,
    note: "Referred by Asha",
    notify: false,
    ...overrides,
  });
  const add = (overrides: Partial<AddClientRequest> = {}, token = "owner-token") => post("/admin/clients/new", added(overrides), token);

  it("saves who added them, with what the team knows, and the note as a team note", async () => {
    world.tables.profiles!.push({ id: "user-team", email: "helper@example.com" });
    world.tables.admin_emails!.push({ email: "helper@example.com", is_owner: false, name: "Priya" });
    const response = await add({}, "team-token");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, email: "meera@example.com" });
    // Their account, made now: nobody emailed, nobody signed in yet; noted added as it was made.
    expect(world.authAccounts).toEqual([expect.objectContaining({ email: "meera@example.com", last_sign_in_at: null })]);
    const profile = addedProfiles()[0]!;
    expect(addedProfiles()).toEqual([
      expect.objectContaining({ email: "meera@example.com", full_name: "Meera Joshi", phone: "+919800000001", locale: "mr", gender: "female", birth_details: birth, added_by: "user-team", added_by_name: "Priya" }),
    ]);
    expect(profile.added_at).toBe(profile.created_at);
    expect(world.tables.team_notes).toEqual([expect.objectContaining({ client_email: "meera@example.com", body: "Referred by Asha", updated_by: "user-team" })]);
    // Not asked to email them: nothing sent.
    expect(world.emails).toHaveLength(0);
  });

  it("emails a welcome in their language when asked, with a Sign in button to their account", async () => {
    await add({ notify: true, note: undefined, gender: null, birth: null, phone: "" });
    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "meera@example.com", subject: "सिद्धेश यांनी तुम्हाला क्लायंट म्हणून जोडले आहे", key: "client-added-meera@example.com" });
    expect(email.html).toContain("नमस्कार Meera");
    expect(email.html).toContain("/mr/account/");
    expect(world.tables.team_notes).toHaveLength(0);
  });

  it("an email that's already a client (saved, booked or with a plan) isn't added again", async () => {
    await add();
    expect(await errorCode(await add({ name: "Someone else" }))).toBe("already_client");
    expect(addedProfiles()).toHaveLength(1);

    await bookAndPay();
    expect(await errorCode(await add({ email: "asha@example.com" }))).toBe("already_client");
    world.tables.client_subscriptions!.push({ id: "s1", email: "neha@example.com", contact_name: "Neha", status: "active" });
    expect(await errorCode(await add({ email: "neha@example.com" }))).toBe("already_client");
    expect(addedProfiles()).toHaveLength(1);
  });

  it("someone whose only booking is an unpaid attempt on the website can still be added", async () => {
    await post("/bookings/order", order({ contact: { name: "Ravi", email: "ravi@example.com", phone: "+919876543210" } }));
    expect(world.tables.bookings!.at(-1)).toMatchObject({ contact_email: "ravi@example.com", status: "held" });
    expect((await add({ email: "ravi@example.com" })).status).toBe(200);
  });

  it("needs the team, a name, a real email and a sensible number", async () => {
    expect((await add({}, "client-token")).status).toBe(403);
    expect((await post("/admin/clients/new", added())).status).toBe(401);
    expect(await errorCode(await add({ name: " " }))).toBe("bad_request");
    expect(await errorCode(await add({ email: "meera" }))).toBe("bad_request");
    expect(await errorCode(await add({ phone: "98000" }))).toBe("bad_request");
    expect(world.authAccounts).toHaveLength(0);
  });

  it("someone with their own account keeps it: only its empty fields are filled, and it's noted they were added", async () => {
    world.tables.profiles!.push({ id: "user-meera", email: "meera@example.com", full_name: "Meera J", phone: "", locale: "en", gender: null, birth_details: null, added_at: null, created_at: "2026-10-01T00:00:00.000Z" });
    expect((await add()).status).toBe(200);
    expect(world.authAccounts).toHaveLength(0);
    expect(world.tables.profiles).toEqual([
      expect.objectContaining({ id: "user-meera", full_name: "Meera J", phone: "+919800000001", locale: "en", gender: "female", birth_details: birth, added_by: "user-owner" }),
    ]);
  });
});

describe("the team role", () => {
  it("runs sessions but can't refund, cancel a confirmed session or connect Google Calendar", async () => {
    const id = await bookAndPay();
    expect((await post(`/admin/bookings/${id}/confirm`, {}, "team-token")).status).toBe(200);
    const refused = await post(`/admin/bookings/${id}/refund`, { amountPaise: 100, cancel: false, notify: false }, "team-token");
    expect(refused.status).toBe(403);
    expect(await errorCode(refused)).toBe("owner_only");
    expect(await errorCode(await post(`/admin/bookings/${id}/decline`, {}, "team-token"))).toBe("owner_only");
    expect(bookingRow(id).status).toBe("confirmed");
    expect((await post("/admin/google/connect", { returnTo: "https://vidhilikhit.example/dashboard/" }, "team-token")).status).toBe(403);
    expect((await post("/admin/bookings/" + id + "/refund", { amountPaise: 100, cancel: false, notify: false }, "client-token")).status).toBe(403);
  });

  it("declines a request (nothing is charged)", async () => {
    const id = await bookAndPay();
    expect((await post(`/admin/bookings/${id}/decline`, { note: "Not this week." }, "team-token")).status).toBe(200);
    expect(bookingRow(id).status).toBe("declined");
  });
});

describe("session notes", () => {
  /** Shares a booking's notes as the dashboard does: a form with the files. */
  const share = (id: string, files: File[] = [], token = "owner-token") => {
    const form = new FormData();
    for (const file of files) form.append("files", file, file.name);
    return app.request(`/api/admin/bookings/${id}/notes/share`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  };
  const pdf = (name: string, bytes = 1200) => new File([new Uint8Array(bytes).fill(37)], name, { type: "application/pdf" });
  const noteRow = (id: string) => world.tables.session_notes!.find((row) => row.booking_id === id)!;
  const write = (id: string, body: string) => world.tables.session_notes!.push({ booking_id: id, body, shared_at: null, files: [] });

  it("email the note, as formatted, with the files attached; only the files' names and sizes are kept", async () => {
    const id = await bookAndPay();
    write(id, "### Remedies\n- Chant the **Gayatri** mantra each morning\n- Wear a pearl on Monday");
    const chart = new File(["chart"], "chart.png", { type: "image/png" });
    const response = await share(id, [pdf("remedies.pdf"), chart]);
    expect(response.status).toBe(200);
    const body = (await response.json()) as ShareNotesResponse;

    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "asha@example.com", subject: "Notes from your session: Career Consultation" });
    expect(email.html).toContain("Remedies</p>");
    expect(email.html).toContain("<li style=\"margin:0 0 4px\">Chant the <strong>Gayatri</strong> mantra each morning</li>");
    expect(email.html).toContain("Attached to this email: remedies.pdf, chart.png.");
    expect(email.text).toContain("• Chant the Gayatri mantra each morning");
    expect(email.attachments.map((file) => file.filename)).toEqual(["remedies.pdf", "chart.png"]);
    expect(atob(email.attachments[1]!.content)).toBe("chart");
    expect(atob(email.attachments[0]!.content)).toHaveLength(1200);

    expect(noteRow(id).shared_at).toBeTruthy();
    expect(noteRow(id).files).toEqual([
      { name: "remedies.pdf", size: 1200, sent_at: body.sharedAt },
      { name: "chart.png", size: 5, sent_at: body.sharedAt },
    ]);
    expect(body.files).toEqual([
      { name: "remedies.pdf", size: 1200, sentAt: body.sharedAt },
      { name: "chart.png", size: 5, sentAt: body.sharedAt },
    ]);
  });

  it("can be emailed again: the note alone, or with files added to the list", async () => {
    const id = await bookAndPay();
    write(id, "Chant the Gayatri mantra each morning.");
    await share(id, [pdf("remedies.pdf")]);
    clock += 60_000;
    const again = await share(id);
    expect(again.status).toBe(200);
    expect(world.emails.at(-1)!.attachments).toEqual([]);
    expect(world.emails.at(-1)!.html).not.toContain("Attached to this email");
    expect(noteRow(id).files).toHaveLength(1);
    clock += 60_000;
    const third = (await (await share(id, [pdf("chart.pdf", 10)])).json()) as ShareNotesResponse;
    expect(third.files.map((file) => file.name)).toEqual(["remedies.pdf", "chart.pdf"]);
    expect(new Set(third.files.map((file) => file.sentAt)).size).toBe(2);
  });

  it("can be files alone, but need a note or a file", async () => {
    const id = await bookAndPay();
    expect(await errorCode(await share(id, [pdf("remedies.pdf")]))).toBe("no_notes");
    write(id, "   ");
    expect(await errorCode(await share(id))).toBe("no_notes");
    expect((await share(id, [pdf("remedies.pdf")])).status).toBe(200);
    expect(world.emails.at(-1)!.attachments).toHaveLength(1);
  });

  it("refuse other kinds of file, too many files, or too much for one email, before sending anything", async () => {
    const id = await bookAndPay();
    write(id, "Notes.");
    const sentBefore = world.emails.length;
    const word = new File(["x"], "notes.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    expect(await errorCode(await share(id, [word]))).toBe("bad_file");
    const eleven = Array.from({ length: 11 }, (_, at) => pdf(`page-${at}.pdf`, 10));
    const many = await share(id, eleven);
    expect(many.status).toBe(413);
    expect(await errorCode(many)).toBe("too_large");
    const big = await share(id, [pdf("one.pdf", 8 * 1024 * 1024), pdf("two.pdf", 8 * 1024 * 1024)]);
    expect(big.status).toBe(413);
    expect((await share(id, [pdf("one.pdf", 7 * 1024 * 1024), pdf("two.pdf", 7 * 1024 * 1024)])).status).toBe(200);
    expect(world.emails.length).toBe(sentBefore + 1);
  });

  it("keep a file's own name, without folders or odd characters", async () => {
    const id = await bookAndPay();
    write(id, "Notes.");
    await share(id, [pdf("../../reports/\u0007Asha chart.pdf")]);
    expect(world.emails.at(-1)!.attachments[0]!.filename).toBe("Asha chart.pdf");
    expect(noteRow(id).files).toEqual([expect.objectContaining({ name: "Asha chart.pdf" })]);
  });

  it("record nothing when the email can't be sent", async () => {
    const id = await bookAndPay();
    write(id, "Notes.");
    world.settings.emailDown = true;
    expect(await errorCode(await share(id, [pdf("remedies.pdf")]))).toBe("email_failed");
    world.settings.emailDown = false;
    expect(noteRow(id)).toMatchObject({ shared_at: null, files: [] });
  });

  it("are shared by the team only, as a form", async () => {
    const id = await bookAndPay();
    write(id, "Notes.");
    expect((await share(id, [], "client-token")).status).toBe(403);
    expect((await share(id, [], "team-token")).status).toBe(200);
    expect((await post(`/admin/bookings/${id}/notes/share`, { files: 1 }, "owner-token")).status).toBe(400);
  });
});

describe("the client changes their details", () => {
  const changed = { details: { birth: { ...birth, time: "07:15" }, question: "Is March good for a new job?" }, phone: "+919811111111" };

  it("until the session starts: saved, noted in the history, and the team emailed", async () => {
    const id = await bookAndPay("client-token");
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    const response = await post(`/bookings/${id}/details`, changed, "client-token");
    expect(response.status).toBe(200);
    expect(bookingRow(id)).toMatchObject({ contact_phone: "+919811111111", details: { birth: { time: "07:15" }, question: "Is March good for a new job?" } });
    expect(world.tables.booking_events!.some((event) => event.booking_id === id && event.kind === "details_changed")).toBe(true);
    const email = world.emails.at(-1)!;
    expect(email.to).toBe("owner@example.com");
    expect(email.html).toContain("Is March good for a new job?");
    // The same again changes nothing and emails no one.
    const sent = world.emails.length;
    await post(`/bookings/${id}/details`, changed, "client-token");
    expect(world.emails).toHaveLength(sent);
  });

  it("not for someone else's booking, nor after the session started, nor missing what the consultation needs", async () => {
    const id = await bookAndPay("client-token");
    expect((await post(`/bookings/${id}/details`, changed)).status).toBe(401);
    expect(await errorCode(await post(`/bookings/${id}/details`, changed, "owner-token"))).toBe("not_found");
    expect(await errorCode(await post(`/bookings/${id}/details`, { ...changed, details: { question: "only this" } }, "client-token"))).toBe("missing_details");
    expect((await post(`/bookings/${id}/details`, { ...changed, phone: "98111" }, "client-token")).status).toBe(400);
    clock = Date.parse(TUESDAY_10) + 1;
    expect(await errorCode(await post(`/bookings/${id}/details`, changed, "client-token"))).toBe("cannot_edit");
  });
});

describe("the team changes what a client shared", () => {
  it("on any booking, taking what they have, noted in the history, nobody emailed", async () => {
    const id = await bookAndPay("client-token");
    const team = (details: object, token = "team-token") => post(`/admin/bookings/${id}/details`, { details }, token);
    expect((await team({ question: "x" }, "client-token")).status).toBe(403);
    expect((await team({ birth: { ...birth, date: "15-08-1994" } })).status).toBe(400);

    const sent = world.emails.length;
    const body = (await (await team({ birth: { ...birth, time: "06:50" }, question: "Told on the phone: also ask about March." })).json()) as BookingResponse;
    expect(body.booking.id).toBe(id);
    expect(bookingRow(id).details).toMatchObject({ birth: { time: "06:50" }, question: "Told on the phone: also ask about March." });
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ booking_id: id, kind: "details_changed_by_team" });
    expect(world.emails).toHaveLength(sent);

    // Missing parts are allowed (like New booking), and a finished session can still be corrected.
    clock = Date.parse(TUESDAY_10) + 2 * HOUR;
    expect((await team({ question: "Only the question now." }, "owner-token")).status).toBe(200);
    expect(bookingRow(id).details).toEqual({ question: "Only the question now." });
  });
});

describe("the client cancels", () => {
  const confirmed = async () => {
    const id = await bookAndPay("client-token");
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    return id;
  };

  it("before Siddhesh confirms: the hold is released", async () => {
    const id = await bookAndPay("client-token");
    const body = (await (await post(`/bookings/${id}/cancel`, {}, "client-token")).json()) as CancelBookingResponse;
    expect(body).toMatchObject({ booking: { status: "cancelled" }, terms: { kind: "release", amountPaise: 329_900 } });
    expect(world.razorpay.some((call) => call.path.endsWith("/refund"))).toBe(false);
  });

  it("24 hours or more before a confirmed session: everything back", async () => {
    const id = await confirmed();
    const body = (await (await post(`/bookings/${id}/cancel`, {}, "client-token")).json()) as CancelBookingResponse;
    expect(body.terms).toEqual({ kind: "refund", percent: 100, amountPaise: 329_900 });
    expect(world.razorpay.at(-1)).toMatchObject({ path: "/v1/payments/pay_TESTPAY01/refund", body: { amount: 329_900, speed: "normal" } });
    // Razorpay processed it at once, so the booking is already settled.
    expect(body.booking).toMatchObject({ status: "refunded", payment: { status: "refunded", refundedPaise: 329_900 } });
  });

  it("less than 24 hours before: cancelled without a refund, and the time freed", async () => {
    const id = await confirmed();
    clock = Date.parse(TUESDAY_10) - 5 * HOUR;
    const before = world.razorpay.length;
    const body = (await (await post(`/bookings/${id}/cancel`, {}, "client-token")).json()) as CancelBookingResponse;
    expect(body.terms).toEqual({ kind: "refund", percent: 0, amountPaise: 0 });
    expect(body.booking).toMatchObject({ status: "cancelled", payment: { status: "captured", refundedPaise: 0 } });
    expect(world.razorpay).toHaveLength(before);
    expect(world.emails.at(-2)?.html).toContain("less than 24 hours before the session");
    expect(world.emails.at(-1)?.html).toContain("nothing goes back under the policy");
  });

  it("only their own booking, and only when signed in", async () => {
    const id = await bookAndPay("client-token");
    expect((await post(`/bookings/${id}/cancel`, {})).status).toBe(401);
    expect((await post(`/bookings/${id}/cancel`, {}, "owner-token")).status).toBe(404);
  });
});

describe("the sweep", () => {
  it("needs the cron secret", async () => {
    expect((await post("/cron/sweep", {}, undefined, { "x-cron-secret": "wrong" })).status).toBe(401);
  });

  it("frees lapsed holds and declines bookings not confirmed in time", async () => {
    const held = (await (await post("/bookings/order", order({ startsAt: "2026-11-04T04:30:00.000Z" }))).json()) as CreateOrderResponse;
    const waiting = await bookAndPay();
    clock = Date.parse("2026-11-03T03:00:00Z"); // past the 07:30 IST deadline
    const body = (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
    expect(body).toMatchObject({ expired: 1, declined: 1 });
    expect(bookingRow(held.bookingId).status).toBe("expired");
    expect(bookingRow(waiting).status).toBe("declined");
    expect(world.emails.at(-1)).toMatchObject({ to: "asha@example.com", key: `declined-${waiting}` });
  });

  it("gives clients saved before profiles held them their accounts, keeping who added them and when", async () => {
    const saved = (email: string, fields: object = {}) => ({
      email,
      name: "Meera Joshi",
      phone: "+919800000001",
      locale: "mr",
      gender: "female",
      birth_details: birth,
      added_by: null,
      added_by_name: "Priya",
      created_at: "2026-10-05T10:00:00.000Z",
      ...fields,
    });
    world.tables.clients!.push(saved("meera@example.com"), saved("ravi@example.com", { name: "Ravi", phone: "", gender: null, birth_details: null, added_by: "user-owner", added_by_name: null }));
    const body = (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
    expect(body.clientsMoved).toBe(2);
    expect(world.tables.clients).toEqual([]);
    expect(world.authAccounts.map((account) => account.email)).toEqual(["meera@example.com", "ravi@example.com"]);
    expect(world.tables.profiles!.find((row) => row.email === "meera@example.com")).toMatchObject({
      full_name: "Meera Joshi",
      phone: "+919800000001",
      locale: "mr",
      gender: "female",
      birth_details: birth,
      added_by: null,
      added_by_name: "Priya",
      added_at: "2026-10-05T10:00:00.000Z",
    });
    expect(world.tables.profiles!.find((row) => row.email === "ravi@example.com")).toMatchObject({ added_by: "user-owner", added_by_name: null });
    // Nobody emailed; the next sweep has nothing to move.
    expect(world.emails).toHaveLength(0);
    expect(((await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse).clientsMoved).toBe(0);
  });
});

describe("without a payment gateway's keys (booking on WhatsApp)", () => {
  beforeEach(() => {
    app = createApp(readEnv({ ...vars, RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "" }, "node"), world.fetcher, () => clock);
  });
  const handMade = (payment: CreateOwnerBookingRequest["payment"]): CreateOwnerBookingRequest => ({
    service: "career-consultation",
    startsAt: TUESDAY_10,
    locale: "en",
    contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
    details: {},
    payment,
    notify: true,
  });

  it("turns off only new online bookings", async () => {
    for (const response of [
      await app.request("/api/bookings/availability?service=career-consultation"),
      await post("/bookings/quote", { service: "career-consultation" }),
      await post("/bookings/order", order()),
    ]) {
      expect(response.status).toBe(503);
      expect(await errorCode(response)).toBe("not_configured");
    }
  });

  it("lets the team book by hand, and the status page, Google Calendar and the sweep work", async () => {
    const made = await post("/admin/bookings", handMade({ kind: "outside", amountPaise: 150000 }), "owner-token");
    expect(made.status).toBe(200);
    const { booking } = (await made.json()) as CreateOwnerBookingResponse;
    expect(bookingRow(booking.id)).toMatchObject({ status: "confirmed", paid_by: "outside" });
    expect(world.emails.map((email) => email.key)).toEqual([`confirmed-${booking.id}`]);

    expect((await app.request(`/api/bookings/${booking.id}`)).status).toBe(200);
    expect((await post("/admin/google/connect", { returnTo: "http://localhost:3000/dashboard/" }, "owner-token")).status).toBe(200);
    const sweep = await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" });
    expect(sweep.status).toBe(200);
  });

  it("refuses a payment link", async () => {
    const link = await post("/admin/bookings", handMade({ kind: "link", amountPaise: 219900, payBy: new Date(clock + 3 * HOUR).toISOString() }), "owner-token");
    expect(link.status).toBe(503);
    expect(await errorCode(link)).toBe("not_configured");
    expect(world.tables.bookings).toHaveLength(0);
  });
});

describe("how clients book: WhatsApp", () => {
  const whatsappMode = () => world.tables.site_content!.push({ key: "booking", draft: {}, published: { mode: "whatsapp" } });
  const handMade = (payment: CreateOwnerBookingRequest["payment"]): CreateOwnerBookingRequest => ({
    service: "career-consultation",
    startsAt: TUESDAY_10,
    locale: "en",
    contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
    details: {},
    payment,
    notify: false,
  });
  const linkTo = (hours: number) => ({ kind: "link" as const, amountPaise: 219900, payBy: new Date(clock + hours * HOUR).toISOString() });

  it("turns new online bookings off, with the gateway's keys set", async () => {
    whatsappMode();
    for (const response of [
      await app.request("/api/bookings/availability?service=career-consultation"),
      await post("/bookings/quote", { service: "career-consultation" }),
      await post("/bookings/order", order()),
    ]) {
      expect(response.status).toBe(503);
      expect(await errorCode(response)).toBe("not_configured");
    }
    expect(world.razorpay).toHaveLength(0);
  });

  it("refuses new payment links, but the team still books by hand", async () => {
    whatsappMode();
    const link = await post("/admin/bookings", handMade(linkTo(3)), "owner-token");
    expect(link.status).toBe(409);
    expect(await errorCode(link)).toBe("online_off");
    expect((await post("/admin/bookings", handMade({ kind: "outside", amountPaise: 150000 }), "owner-token")).status).toBe(200);
  });

  it("keeps a payment link sent before the switch payable until its deadline", async () => {
    const sent = (await (await post("/admin/bookings", handMade(linkTo(3)), "owner-token")).json()) as CreateOwnerBookingResponse;
    whatsappMode();
    const checkout = await app.request(`/api/bookings/${sent.booking.id}/checkout`);
    expect(checkout.status).toBe(200);
    expect(((await checkout.json()) as BookingCheckoutResponse).checkout.orderId).toBe(String(paymentRow(sent.booking.id).provider_order_id));
  });

  it("is online again once online is published", async () => {
    world.tables.site_content!.push({ key: "booking", draft: {}, published: { mode: "online" } });
    expect((await app.request("/api/bookings/availability?service=career-consultation")).status).toBe(200);
  });
});

describe("emails around a session", () => {
  const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
  const kinds = (id: string) => world.tables.booking_events!.filter((event) => event.booking_id === id).map((event) => event.kind);

  it("reminds a confirmed session the day before, once, with the Meet link and WhatsApp", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    world.tables.site_content!.push({ key: "site", published: { contact: { whatsapp: "+919422000000" } } });
    expect((await sweep()).reminded).toBe(0); // 26 hours ahead
    clock = Date.parse("2026-11-02T11:00:00+05:30"); // 23 hours ahead
    expect((await sweep()).reminded).toBe(1);
    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "asha@example.com", subject: "Reminder: Career Consultation, Tuesday, 3 November 2026 at 10:00 am IST" });
    expect(email.html).toContain("https://wa.me/919422000000?text=");
    expect(kinds(id)).toContain("reminder_sent");
    expect((await sweep()).reminded).toBe(0);
  });

  it("doesn't remind a session confirmed within the day", async () => {
    const id = await bookAndPay();
    clock = Date.parse("2026-11-02T12:00:00+05:30");
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect((await sweep()).reminded).toBe(0);
  });

  it("asks for a review a few hours after the session, in the daytime only, and retries when the email fails", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    bookingRow(id).status = "completed";
    clock = Date.parse("2026-11-03T12:00:00+05:30"); // ended 10:25, too soon
    expect((await sweep()).reviewsAsked).toBe(0);
    clock = Date.parse("2026-11-03T21:00:00+05:30"); // late evening: waits for the morning
    expect((await sweep()).reviewsAsked).toBe(0);
    clock = Date.parse("2026-11-04T09:10:00+05:30");
    world.settings.emailDown = true;
    expect((await sweep()).reviewsAsked).toBe(0);
    expect(bookingRow(id).review_asked_at).toBeNull();
    world.settings.emailDown = false;
    expect((await sweep()).reviewsAsked).toBe(1);
    const email = world.emails.at(-1)!;
    expect(email.subject).toBe("How was your consultation, Asha?");
    expect(email.html).toContain(`/en/review/?name=Asha&amp;for=career-consultation&amp;ref=${bookingRow(id).reference}`);
    expect(kinds(id)).toContain("review_asked");
    expect((await sweep()).reviewsAsked).toBe(0);
  });

  it("doesn't ask a client who already reviewed", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    bookingRow(id).status = "completed";
    world.tables.reviews!.push({ email: "asha@example.com", booking_id: null });
    clock = Date.parse("2026-11-04T10:00:00+05:30");
    expect((await sweep()).reviewsAsked).toBe(0);
  });
});

describe("bookings the owner makes", () => {
  const made = (overrides: Partial<CreateOwnerBookingRequest> = {}): CreateOwnerBookingRequest => ({
    service: "career-consultation",
    startsAt: TUESDAY_10,
    locale: "en",
    contact: { name: "Asha Patil", email: "Asha@Example.com", phone: "+919876543210" },
    details: {},
    payment: { kind: "outside", amountPaise: 150000 },
    notify: true,
    ...overrides,
  });
  const make = (overrides: Partial<CreateOwnerBookingRequest> = {}, token = "owner-token") => post("/admin/bookings", made(overrides), token);
  const kinds = (id: string) => world.tables.booking_events!.filter((event) => event.booking_id === id).map((event) => event.kind);
  const linkTo = (hours: number) => ({ kind: "link" as const, amountPaise: 219900, payBy: new Date(clock + hours * HOUR).toISOString() });
  const pay = async (id: string, paymentId = "pay_TESTPAY09") => {
    const orderId = String(paymentRow(id).provider_order_id);
    const signature = await hmacHex("razorpay-secret", `${orderId}|${paymentId}`);
    return post("/bookings/verify", { bookingId: id, result: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } });
  };

  it("gives a new client typed in an account with their birth details, and leaves one already there as it is", async () => {
    expect((await make({ details: { birth }, payment: linkTo(3) })).status).toBe(200);
    expect(addedProfiles()).toEqual([
      expect.objectContaining({ email: "asha@example.com", full_name: "Asha Patil", phone: "+919876543210", locale: "en", birth_details: birth, added_by: "user-owner" }),
    ]);
    expect(world.authAccounts).toHaveLength(1);
    await make({ startsAt: "2026-11-03T08:30:00.000Z", contact: { name: "Asha P.", email: "asha@example.com", phone: "+919876543210" } });
    expect(world.tables.profiles).toEqual([expect.objectContaining({ full_name: "Asha Patil" })]);
    expect(world.authAccounts).toHaveLength(1);
  });

  it("a client with their own account isn't noted as added when the team books for them", async () => {
    world.tables.profiles!.push({ id: "user-asha", email: "asha@example.com", full_name: "Asha Patil", phone: "", locale: "en", added_at: null, created_at: "2026-10-01T00:00:00.000Z" });
    expect((await make({ payment: linkTo(3) })).status).toBe(200);
    expect(world.authAccounts).toHaveLength(0);
    expect(world.tables.profiles).toEqual([expect.objectContaining({ id: "user-asha", phone: "+919876543210", added_at: null })]);
  });

  it("paid to Siddhesh: confirmed at once, in the calendar with Meet, the client emailed, in their account", async () => {
    world.tables.profiles!.push({ id: "user-client", email: "asha@example.com" });
    await connectGoogle();
    const response = await make({ note: "Paid by UPI", details: { birth } });
    expect(response.status).toBe(200);
    const body = (await response.json()) as CreateOwnerBookingResponse;
    expect(body).toMatchObject({ calendar: "added", booking: { status: "confirmed", paidBy: "outside", payLink: false, meetUrl: "https://meet.google.com/abc-defg-hij" } });
    expect(bookingRow(body.booking.id)).toMatchObject({ made_by: "user-owner", paid_by: "outside", amount_paise: 150000, user_id: "user-client", contact_email: "asha@example.com" });
    expect(world.tables.booking_events!.find((event) => event.booking_id === body.booking.id)).toMatchObject({ kind: "made_by_owner", to_status: "confirmed", note: "Paid by UPI" });
    expect(world.emails.map((email) => email.key)).toEqual([`confirmed-${body.booking.id}`]);
    expect(world.razorpay).toHaveLength(0);
  });

  it("paid to Siddhesh: keeps how it was paid and its reference, for invoices", async () => {
    const body = (await (await make({ payment: { kind: "outside", amountPaise: 150000, method: "upi", reference: "  4123 4567  8901 " } })).json()) as CreateOwnerBookingResponse;
    expect(bookingRow(body.booking.id)).toMatchObject({ paid_via: "upi", paid_reference: "4123 4567 8901" });
    // Neither is required; an empty reference is none.
    const plain = (await (await make({ startsAt: "2026-11-03T08:30:00.000Z", payment: { kind: "outside", amountPaise: 150000, reference: " " } })).json()) as CreateOwnerBookingResponse;
    expect(bookingRow(plain.booking.id)).toMatchObject({ paid_via: null, paid_reference: null });
    // Only for money paid directly, and only the known methods.
    const free = (await (await make({ startsAt: "2026-11-03T10:30:00.000Z", payment: { kind: "free" } })).json()) as CreateOwnerBookingResponse;
    expect(bookingRow(free.booking.id).paid_via).toBeUndefined();
    const cheque = { kind: "outside", amountPaise: 150000, method: "cheque" } as unknown as CreateOwnerBookingRequest["payment"];
    expect(await errorCode(await make({ startsAt: "2026-11-04T04:30:00.000Z", payment: cheque }))).toBe("bad_request");
  });

  it("an owner sets or corrects how it was paid later; noted without the values; not for the team or other bookings", async () => {
    const online = await bookAndPay(undefined, ravi);
    const body = (await (await make()).json()) as CreateOwnerBookingResponse;
    const id = body.booking.id;
    const change = (input: object, token = "owner-token", bookingId = id) => post(`/admin/bookings/${bookingId}/direct-payment`, input, token);

    expect((await change({ method: "bank_transfer", reference: "NEFT N123456789" })).status).toBe(200);
    expect(bookingRow(id)).toMatchObject({ paid_via: "bank_transfer", paid_reference: "NEFT N123456789" });
    expect(world.tables.booking_events!.at(-1)).toMatchObject({ booking_id: id, kind: "direct_payment_changed" });
    expect(JSON.stringify(world.tables.booking_events!.at(-1))).not.toContain("N123456789");
    // The same again: nothing more is noted.
    const noted = world.tables.booking_events!.length;
    await change({ method: "bank_transfer", reference: "NEFT N123456789" });
    expect(world.tables.booking_events!).toHaveLength(noted);
    // Cleared.
    await change({});
    expect(bookingRow(id)).toMatchObject({ paid_via: null, paid_reference: null });

    const refused = await change({ method: "upi" }, "team-token");
    expect(refused.status).toBe(403);
    expect(await errorCode(refused)).toBe("owner_only");
    expect((await change({ method: "upi" }, "client-token")).status).toBe(403);
    expect(await errorCode(await change({ method: "cheque" }))).toBe("bad_request");
    expect(await errorCode(await change({ reference: "x".repeat(201) }))).toBe("bad_request");

    expect(await errorCode(await change({ method: "upi" }, "owner-token", online))).toBe("not_direct");
    expect(bookingRow(online).paid_via).toBeUndefined();
  });

  it("free: says so in the email; the client can't cancel it online, and Siddhesh cancels it without a refund", async () => {
    world.tables.profiles!.push({ id: "user-client", email: "asha@example.com" });
    const body = (await (await make({ payment: { kind: "free" } })).json()) as CreateOwnerBookingResponse;
    expect(body.calendar).toBe("not_connected");
    expect(bookingRow(body.booking.id)).toMatchObject({ status: "confirmed", paid_by: "free", amount_paise: 0 });
    expect(world.emails[0]?.html).toContain("Free");

    const cancel = await post(`/bookings/${body.booking.id}/cancel`, {}, "client-token");
    expect(cancel.status).toBe(409);
    expect(await errorCode(cancel)).toBe("cannot_cancel");

    await post(`/admin/bookings/${body.booking.id}/decline`, { note: "Siddhesh is travelling" }, "owner-token");
    expect(bookingRow(body.booking.id).status).toBe("cancelled");
    expect(kinds(body.booking.id)).toContain("cancelled_by_owner");
    expect(world.razorpay).toHaveLength(0);
    const email = world.emails.at(-1)!;
    expect(email.key).toBe(`declined-${body.booking.id}`);
    expect(email.html).toContain("Siddhesh is travelling");
    expect(email.html).not.toContain("refund");
    expect(email.html).not.toContain("held");
  });

  it("a payment link: the time waits, the client pays from the status page, and it confirms itself once", async () => {
    await connectGoogle();
    const body = (await (await make({ payment: linkTo(3) })).json()) as CreateOwnerBookingResponse;
    const id = body.booking.id;
    expect(body.booking).toMatchObject({ status: "held", payLink: true, paidBy: "online" });
    expect(paymentRow(id)).toMatchObject({ status: "created", amount_paise: 219900 });
    expect(world.emails.map((email) => email.key)).toEqual([`paylink-${id}`]);
    expect(world.emails[0]?.html).toContain("Pay and confirm");
    expect(world.emails[0]?.html).toContain(`/en/book/status/?id=${id}`);

    const checkout = (await (await app.request(`/api/bookings/${id}/checkout`)).json()) as BookingCheckoutResponse;
    expect(checkout).toMatchObject({
      checkout: { provider: "razorpay", orderId: paymentRow(id).provider_order_id, publicKey: "rzp_test_key" },
      amountPaise: 219900,
      contact: { name: "Asha Patil" },
    });

    const paid = (await (await pay(id)).json()) as BookingResponse;
    expect(paid.booking).toMatchObject({ status: "confirmed", payLink: false, meetUrl: "https://meet.google.com/abc-defg-hij" });
    expect(paymentRow(id).status).toBe("captured");
    expect(kinds(id)).toEqual(["made_by_owner", "payment_received", "paid_link"]);
    expect(world.emails.slice(1).map((email) => [email.to, email.subject])).toEqual([
      ["asha@example.com", "Confirmed: Career Consultation, Tuesday, 3 November 2026 at 10:00 am IST"],
      ["owner@example.com", "Paid: Asha Patil, Tuesday, 3 November 2026 at 10:00 am IST"],
    ]);

    // The webhook arrives afterwards: nothing more is charged or sent.
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTPAY09", order_id: paymentRow(id).provider_order_id, method: "upi" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(world.razorpay.filter((call) => call.path.endsWith("/capture"))).toHaveLength(1);
    expect(world.emails).toHaveLength(3);
    expect((await app.request(`/api/bookings/${id}/checkout`)).status).toBe(409);
  });

  it("a paid link whose time was taken meanwhile waits as a request instead", async () => {
    const link = (await (await make({ payment: linkTo(3) })).json()) as CreateOwnerBookingResponse;
    const other = await bookAndPay(undefined, ravi);
    await post(`/admin/bookings/${other}/confirm`, {}, "owner-token");
    await pay(link.booking.id);
    expect(bookingRow(link.booking.id).status).toBe("awaiting_approval");
    expect(paymentRow(link.booking.id).status).toBe("authorized");
  });

  it("a link nobody pays is let go at its deadline; Siddhesh can cancel one before, without emailing", async () => {
    const late = (await (await make({ payment: linkTo(1) })).json()) as CreateOwnerBookingResponse;
    const dropped = (await (await make({ payment: linkTo(5), startsAt: "2026-11-03T08:30:00.000Z" })).json()) as CreateOwnerBookingResponse;
    const sent = world.emails.length;
    await post(`/admin/bookings/${dropped.booking.id}/decline`, {}, "owner-token");
    expect(bookingRow(dropped.booking.id).status).toBe("cancelled");
    expect(world.emails).toHaveLength(sent);

    clock += 2 * HOUR;
    await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" });
    expect(bookingRow(late.booking.id).status).toBe("expired");
    expect((await app.request(`/api/bookings/${late.booking.id}/checkout`)).status).toBe(409);
  });

  it("refuses a confirmed time, a past time, a deadline after the session, and anyone outside the team", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(await errorCode(await make())).toBe("time_taken");
    expect(await errorCode(await make({ startsAt: "2026-11-01T04:30:00.000Z" }))).toBe("in_past");
    expect(await errorCode(await make({ startsAt: "2026-11-04T04:30:00.000Z", payment: linkTo(72) }))).toBe("bad_deadline");
    expect(await errorCode(await make({ payment: { kind: "outside", amountPaise: 0 } }))).toBe("bad_request");
    expect((await make({}, "client-token")).status).toBe(403);
  });

  it("offers the owner times for any consultation, with no minimum notice and further ahead", async () => {
    const owner = (await (await app.request("/api/admin/times?service=career-consultation", { headers: { Authorization: "Bearer owner-token" } })).json()) as OwnerTimesResponse;
    const clients = ((await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse).days;
    expect(owner.days.length).toBeGreaterThan(clients.length);
    expect(owner.days[0]!.slots[0]! < clients.find((day) => day.slots.length > 0)!.slots[0]!).toBe(true);
    expect((await app.request("/api/admin/times?service=career-consultation", { headers: { Authorization: "Bearer client-token" } })).status).toBe(403);
  });
});

describe("connecting Google Calendar", () => {
  it("sends the owner to Google and saves the connection, encrypted, when they come back", async () => {
    const start = (await (await post("/admin/google/connect", { returnTo: "http://localhost:3000/dashboard/" }, "owner-token")).json()) as GoogleConnectResponse;
    const consent = new URL(start.url);
    expect(consent.origin).toBe("https://accounts.google.com");
    expect(consent.searchParams.get("redirect_uri")).toBe(`${SUPABASE}/functions/v1/api/google/callback`);
    expect(consent.searchParams.get("scope")).toContain("calendar.freebusy");

    const back = await app.request(`/api/google/callback?code=abc&state=${encodeURIComponent(consent.searchParams.get("state") ?? "")}`);
    expect(back.status).toBe(302);
    expect(back.headers.get("Location")).toBe("http://localhost:3000/dashboard/?google=connected");
    const saved = world.tables.google_connection![0]!;
    expect(saved.email).toBe("calendar@example.com");
    expect(saved.refresh_token).not.toContain("google-refresh");
  });

  it("refuses to return anywhere but the website", async () => {
    expect((await post("/admin/google/connect", { returnTo: "https://evil.example/" }, "owner-token")).status).toBe(400);
  });

  it("ignores a callback whose state wasn't signed here or has expired", async () => {
    const stale = await signState(env, { userId: "user-owner", returnTo: "http://localhost:3000/dashboard/", expires: Date.now() - 1 });
    const back = await app.request(`/api/google/callback?code=abc&state=${encodeURIComponent(stale)}`);
    expect(back.headers.get("Location")).toBe("https://vidhilikhit.example/dashboard/?google=failed");
    expect(world.tables.google_connection).toHaveLength(0);
  });
});

describe("combos", () => {
  // A combo Siddhesh published: three consultations in one 75-minute sitting, with its own form.
  const familyPack = {
    priceInr: 9999,
    durationMinutes: 75,
    categories: ["life"],
    icon: "chart",
    combo: {
      consultations: 3,
      worthInr: 12497,
      form: [
        { id: "dob", type: "date", label: { en: "Date of birth", hi: "जन्म तिथि" }, required: true },
        { id: "tob", type: "time", label: { en: "Time of birth" }, required: false },
        {
          id: "person-2",
          type: "section",
          title: { en: "Person 2" },
          accordion: true,
          fields: [
            { id: "p2-name", type: "text", label: { en: "Name" }, required: true },
            { id: "p2-place", type: "location", label: { en: "Birth place" }, required: false },
          ],
        },
      ],
    },
  };
  const answers = { dob: "1990-05-12", tob: "14:30", "p2-name": "Ravi", "p2-place": birth.place, extra: "dropped" };
  const comboOrder = (overrides: Partial<CreateOrderRequest> = {}) => order({ service: "family-pack", details: { answers }, ...overrides });

  beforeEach(() => {
    world.tables.site_content!.push({ key: "services", published: { items: { "family-pack": familyPack } } });
  });

  it("books its own length and price, and keeps its form with the answers", async () => {
    const response = await post("/bookings/order", comboOrder());
    expect(response.status).toBe(200);
    const body = (await response.json()) as CreateOrderResponse;
    expect(body.amountPaise).toBe(999_900);
    const booking = bookingRow(body.bookingId);
    expect(Date.parse(String(booking.ends_at)) - Date.parse(String(booking.starts_at))).toBe(75 * 60_000);
    // Only the form's own questions are kept.
    expect(booking.details).toEqual({ answers: { dob: "1990-05-12", tob: "14:30", "p2-name": "Ravi", "p2-place": birth.place } });
    expect(booking.combo).toEqual({ consultations: 3, form: familyPack.combo.form });
  });

  it("asks for the required questions, and checks each answer is the right kind", async () => {
    expect(await errorCode(await post("/bookings/order", comboOrder({ details: { answers: { tob: "14:30" } } })))).toBe("missing_details");
    expect(await errorCode(await post("/bookings/order", comboOrder({ details: { answers: { ...answers, dob: "1990-02-30" } } })))).toBe("missing_details");
    // A single consultation's details don't make a combo booking.
    expect((await post("/bookings/order", comboOrder({ details: { birth } }))).status).toBe(400);
  });

  it("sends the live form with the open times", async () => {
    const body = (await (await app.request("/api/bookings/availability?service=family-pack")).json()) as AvailabilityResponse;
    expect(body.form).toEqual(familyPack.combo.form);
    // A single consultation without extra questions asks nothing more.
    expect(((await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse).form).toEqual([]);
  });

  it("emails the answers under their questions, and how many consultations", async () => {
    await bookAndPay(undefined, { service: "family-pack", details: { answers } });
    const owner = world.emails.find((email) => email.to === "owner@example.com")!;
    expect(owner.html).toContain("3 consultations in one sitting");
    expect(owner.html).toContain("Person 2 · Name");
    expect(owner.html).toContain("12 May 1990");
    expect(owner.html).toContain("Pusad");
  });

  it("lets Siddhesh book it with only what he has", async () => {
    const response = await post(
      "/admin/bookings",
      {
        service: "family-pack",
        startsAt: TUESDAY_10,
        locale: "en",
        contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
        details: { answers: { "p2-name": "Ravi" } },
        payment: { kind: "free" },
        notify: false,
      } satisfies CreateOwnerBookingRequest,
      "owner-token",
    );
    expect(response.status).toBe(200);
    const { booking } = (await response.json()) as CreateOwnerBookingResponse;
    expect(bookingRow(booking.id)).toMatchObject({ details: { answers: { "p2-name": "Ravi" } }, combo: { consultations: 3 } });
    expect(booking.consultations).toBe(3);
  });

  it("checks a client's changes against the form it was booked with", async () => {
    const id = await bookAndPay("client-token", { service: "family-pack", details: { answers } });
    // Siddhesh changes the form afterwards: the booking keeps its own.
    world.tables.site_content![world.tables.site_content!.length - 1]!.published = { items: { "family-pack": { ...familyPack, combo: { ...familyPack.combo, form: [] } } } };
    const changed = await post(`/bookings/${id}/details`, { details: { answers: { ...answers, "p2-name": "Ravi Patil" } }, phone: "+919876543210" }, "client-token");
    expect(changed.status).toBe(200);
    expect((bookingRow(id).details as { answers: Record<string, unknown> }).answers["p2-name"]).toBe("Ravi Patil");
    expect(await errorCode(await post(`/bookings/${id}/details`, { details: { answers: { tob: "10:00" } }, phone: "+919876543210" }, "client-token"))).toBe("missing_details");
  });
});

describe("a single consultation's extra questions", () => {
  // Career consultation (birth details) with two questions Siddhesh added after its own form.
  const questions = [
    { id: "goal", type: "text", label: { en: "Your main goal", hi: "आपका मुख्य लक्ष्य" }, required: true },
    { id: "since", type: "date", label: { en: "Working since" }, required: false },
  ];
  const publish = (form: unknown[]) =>
    world.tables.site_content!.push({ key: "services", published: { items: { "career-consultation": { questions: form } } } });

  beforeEach(() => publish(questions));

  it("keeps the built-in details, the answers and the questions as they were", async () => {
    const response = await post("/bookings/order", order({ details: { birth, answers: { goal: "A new job", since: "2019-06-01", other: "dropped" } } }));
    expect(response.status).toBe(200);
    const booking = bookingRow(((await response.json()) as CreateOrderResponse).bookingId);
    expect(booking.details).toEqual({ birth, answers: { goal: "A new job", since: "2019-06-01" } });
    expect(booking.questions).toEqual(questions);
    expect(booking.combo ?? null).toBeNull();
  });

  it("asks for the required ones too, and still the built-in details", async () => {
    expect(await errorCode(await post("/bookings/order", order({ details: { birth, answers: { since: "2019-06-01" } } })))).toBe("missing_details");
    expect(await errorCode(await post("/bookings/order", order({ details: { answers: { goal: "A new job" } } })))).toBe("missing_details");
  });

  it("sends the live questions with the open times", async () => {
    const body = (await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse;
    expect(body.form).toEqual(questions);
  });

  it("emails the answers under their questions after the birth details", async () => {
    await bookAndPay(undefined, { details: { birth, answers: { goal: "A new job" } } });
    const owner = world.emails.find((email) => email.to === "owner@example.com")!;
    expect(owner.html).toContain("Your main goal");
    expect(owner.html).toContain("A new job");
  });

  it("without questions, answers sent anyway are dropped", async () => {
    world.tables.site_content!.pop();
    publish([]);
    const response = await post("/bookings/order", order({ details: { birth, answers: { goal: "x" } } }));
    const booking = bookingRow(((await response.json()) as CreateOrderResponse).bookingId);
    expect(booking.details).toEqual({ birth });
    expect(booking.questions ?? null).toBeNull();
  });

  it("checks a client's changes against the questions it was booked with", async () => {
    const id = await bookAndPay("client-token", { details: { birth, answers: { goal: "A new job" } } });
    // Siddhesh removes the questions afterwards: the booking keeps its own.
    world.tables.site_content!.pop();
    publish([]);
    const changed = await post(`/bookings/${id}/details`, { details: { birth, answers: { goal: "Start a business" } }, phone: "+919876543210" }, "client-token");
    expect(changed.status).toBe(200);
    expect(bookingRow(id).details).toEqual({ birth, answers: { goal: "Start a business" } });
    expect(await errorCode(await post(`/bookings/${id}/details`, { details: { birth, answers: {} }, phone: "+919876543210" }, "client-token"))).toBe("missing_details");
  });
});

describe("Google Calendar sync", () => {
  const get = (path: string, token = "owner-token") => app.request(`/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const put = (path: string, body: unknown, token = "owner-token") =>
    app.request(`/api${path}`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
  type Marked = { id: string; extendedProperties?: { private?: { vidhilikhit?: string; bookingId?: string } } };
  const ownEvents = (mark: string) => (world.settings.calendarEvents as Marked[]).filter((event) => event.extendedProperties?.private?.vidhilikhit === mark);
  const settingsRow = (patch: Record<string, unknown> = {}) =>
    world.tables.calendar_settings!.push({ id: true, also_invite: [], extra_calendars: [], sync_token: null, synced_at: null, sync_error: null, ...patch });

  it("opens \"Available\" times beyond the weekly hours, and blocks busy times in the booking and other calendars", async () => {
    await connectGoogle();
    settingsRow({ extra_calendars: ["siddhesh@gmail.com", "hidden@gmail.com"] });
    world.settings.calendarEvents = [
      { id: "open-sunday", summary: "Available", start: { dateTime: "2026-11-08T10:00:00+05:30" }, end: { dateTime: "2026-11-08T11:00:00+05:30" }, transparency: "transparent" },
      { id: "temple", summary: "Puja at temple", start: { dateTime: "2026-11-03T10:00:00+05:30" }, end: { dateTime: "2026-11-03T11:00:00+05:30" } },
      { id: "lunch", summary: "Lunch", start: { dateTime: "2026-11-03T12:00:00+05:30" }, end: { dateTime: "2026-11-03T12:30:00+05:30" }, transparency: "transparent" },
    ];
    world.settings.otherBusy = { "siddhesh@gmail.com": [{ start: "2026-11-03T11:30:00Z", end: "2026-11-03T12:30:00Z" }] }; // 5–6 pm IST

    // Sunday is closed; "Available" opens 10:00 and 10:30 (a 25-minute session ends by 11:00).
    expect(await slotsOn("2026-11-08")).toEqual(["2026-11-08T04:30:00.000Z", "2026-11-08T05:00:00.000Z"]);
    const tuesday = await slotsOn("2026-11-03");
    expect(tuesday).not.toContain(TUESDAY_10); // the temple
    expect(tuesday).toContain("2026-11-03T06:30:00.000Z"); // 12:00: lunch is marked free
    expect(tuesday).not.toContain("2026-11-03T11:30:00.000Z"); // 5 pm: busy in his personal calendar
    expect(tuesday).toContain("2026-11-03T13:00:00.000Z"); // 6:30 pm

    const settings = (await (await get("/admin/calendar/settings")).json()) as CalendarSettingsResponse;
    expect(settings.calendars).toEqual([
      { id: "siddhesh@gmail.com", access: "ok" },
      { id: "hidden@gmail.com", access: "no_access" },
    ]);
  });

  it("lets a session move to an overlapping time though its invitation shows it busy in another calendar", async () => {
    await connectGoogle();
    settingsRow({ extra_calendars: ["siddhesh@gmail.com"] });
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    // Siddhesh's own calendar has the invitation at exactly the session's time, and something else at 5 pm.
    world.settings.otherBusy = {
      "siddhesh@gmail.com": [
        { start: "2026-11-03T04:30:00Z", end: "2026-11-03T04:55:00Z" },
        { start: "2026-11-03T11:30:00Z", end: "2026-11-03T12:00:00Z" },
      ],
    };
    const days = ((await (await get(`/admin/bookings/${id}/times`)).json()) as OwnerTimesResponse).days;
    const tuesday = days.find((day) => day.date === "2026-11-03")!.slots;
    expect(tuesday).toContain("2026-11-03T05:00:00.000Z"); // 10:30: overlaps only its own copy
    expect(tuesday).not.toContain("2026-11-03T11:30:00.000Z"); // 5 pm: really busy
  });

  it("shows a request as a grey event until it's confirmed, and invites \"Also invite\" to the session", async () => {
    await connectGoogle();
    settingsRow({ also_invite: ["siddhesh@gmail.com", "asha@example.com"] });
    const id = await bookAndPay();
    const [grey] = ownEvents("request");
    expect(grey).toMatchObject({ status: "tentative", transparency: "transparent", summary: "Requested · Career Consultation · Asha Patil" });
    expect(grey?.extendedProperties?.private?.bookingId).toBe(id);
    expect(bookingRow(id).request_event_id).toBe(grey?.id);
    // It doesn't block the time.
    expect(await slotsOn("2026-11-03")).toContain(TUESDAY_10);

    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(ownEvents("request")).toEqual([]);
    expect(bookingRow(id).request_event_id).toBeNull();
    const session = world.google.find((call) => call.url.includes("/events?conferenceDataVersion"))!;
    expect(session.body).toMatchObject({
      attendees: [{ email: "asha@example.com" }, { email: "siddhesh@gmail.com" }],
      extendedProperties: { private: { vidhilikhit: "session", bookingId: id } },
    });
  });

  it("starts afresh when another Google account is connected", async () => {
    world.tables.google_connection!.push({ id: true, email: "old@gmail.com", refresh_token: await encryptText(TOKEN_KEY, "refresh"), connected_at: "x" });
    settingsRow({ sync_token: "old-account" });
    const id = await bookAndPay();
    expect(bookingRow(id).request_event_id).toBeTruthy();

    const start = (await (await post("/admin/google/connect", { returnTo: "http://localhost:3000/dashboard/" }, "owner-token")).json()) as GoogleConnectResponse;
    const state = new URL(start.url).searchParams.get("state") ?? "";
    await app.request(`/api/google/callback?code=abc&state=${encodeURIComponent(state)}`);
    expect(world.tables.google_connection![0]!.email).toBe("calendar@example.com");
    expect(world.tables.calendar_settings![0]!.sync_token).toBeNull();
    expect(bookingRow(id).request_event_id).toBeNull();

    await sweep();
    expect(bookingRow(id).request_event_id).toBeTruthy(); // made again in the new calendar
    expect(world.tables.calendar_settings![0]!.sync_token).toMatch(/^sync-/);
  });

  it("starts afresh when the account is disconnected first and another connected", async () => {
    world.tables.google_connection!.push({ id: true, email: "old@gmail.com", refresh_token: await encryptText(TOKEN_KEY, "refresh"), connected_at: "x" });
    settingsRow({ sync_token: "old-account", sync_error: "Google token request failed: invalid_client" });
    const id = await bookAndPay();
    expect(bookingRow(id).request_event_id).toBeTruthy();
    expect(ownEvents("request")).toHaveLength(1);

    expect((await post("/admin/google/disconnect", {}, "owner-token")).status).toBe(200);
    expect(ownEvents("request")).toHaveLength(0); // its grey event left the old calendar
    expect(bookingRow(id).request_event_id).toBeNull();
    expect(world.tables.calendar_settings![0]).toMatchObject({ sync_token: null, sync_error: null });

    const start = (await (await post("/admin/google/connect", { returnTo: "http://localhost:3000/dashboard/" }, "owner-token")).json()) as GoogleConnectResponse;
    const state = new URL(start.url).searchParams.get("state") ?? "";
    await app.request(`/api/google/callback?code=abc&state=${encodeURIComponent(state)}`);
    await sweep();
    expect(bookingRow(id).request_event_id).toBeTruthy(); // made again in the new calendar
    expect(world.tables.calendar_settings![0]!.sync_token).toMatch(/^sync-/);
  });

  it("adds missing grey events in the sweep and removes them when a request is declined", async () => {
    const id = await bookAndPay(); // Google not connected yet
    expect(bookingRow(id).request_event_id ?? null).toBeNull();
    await connectGoogle();
    await sweep();
    expect(ownEvents("request")).toHaveLength(1);
    await post(`/admin/bookings/${id}/decline`, {}, "owner-token");
    expect(ownEvents("request")).toEqual([]);
  });

  it("flags a session moved in Google Calendar; moving it too emails the client the new time", async () => {
    await connectGoogle();
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect((await sweep()).calendarFlags).toBe(0); // the first read: nothing changed

    world.settings.calendarChanges = [{ id: "event-1", status: "confirmed", start: { dateTime: "2026-11-03T11:00:00+05:30" }, end: { dateTime: "2026-11-03T11:25:00+05:30" } }];
    expect((await sweep()).calendarFlags).toBe(1);
    expect(bookingRow(id).calendar_flag).toEqual({ kind: "moved", startsAt: "2026-11-03T05:30:00.000Z", endsAt: "2026-11-03T05:55:00.000Z" });
    expect(bookingRow(id).starts_at).toBe(TUESDAY_10); // nothing moved by itself
    expect(historyOf(id).at(-1)).toEqual(["calendar_moved", "2026-11-03T05:30:00.000Z"]);
    // The same change read again isn't flagged twice.
    world.settings.calendarChanges = [{ id: "event-1", status: "confirmed", start: { dateTime: "2026-11-03T05:30:00Z" }, end: { dateTime: "2026-11-03T05:55:00Z" } }];
    expect((await sweep()).calendarFlags).toBe(0);

    const response = await post(`/admin/bookings/${id}/calendar`, { action: "accept" }, "team-token");
    expect(((await response.json()) as CalendarFlagResponse).booking).toMatchObject({ startsAt: "2026-11-03T05:30:00.000Z", endsAt: "2026-11-03T05:55:00.000Z" });
    expect(bookingRow(id).calendar_flag).toBeNull();
    expect(world.emails.at(-1)).toMatchObject({ to: "asha@example.com", key: `moved-${id}-${Date.parse("2026-11-03T05:30:00Z")}` });
    expect(await errorCode(await post(`/admin/bookings/${id}/calendar`, { action: "accept" }, "owner-token"))).toBe("no_flag");
  });

  it("puts a moved event back, or makes a deleted one again with a new Meet", async () => {
    await connectGoogle();
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    await sweep();

    world.settings.calendarChanges = [{ id: "event-1", status: "confirmed", start: { dateTime: "2026-11-03T05:30:00Z" }, end: { dateTime: "2026-11-03T05:55:00Z" } }];
    await sweep();
    await post(`/admin/bookings/${id}/calendar`, { action: "restore" }, "owner-token");
    expect(world.google.at(-1)).toMatchObject({ body: { start: { dateTime: TUESDAY_10 } } });
    expect(bookingRow(id).calendar_flag).toBeNull();

    world.settings.calendarChanges = [{ id: "event-1", status: "cancelled" }];
    await sweep();
    expect(bookingRow(id).calendar_flag).toEqual({ kind: "removed" });
    expect(await errorCode(await post(`/admin/bookings/${id}/calendar`, { action: "accept" }, "owner-token"))).toBe("bad_request");
    await post(`/admin/bookings/${id}/calendar`, { action: "restore" }, "owner-token");
    expect(bookingRow(id).calendar_flag).toBeNull();
    expect(world.google.filter((call) => call.url.includes("/events?conferenceDataVersion"))).toHaveLength(2);
  });

  it("starts the read again when Google says the sync token is too old", async () => {
    await connectGoogle();
    settingsRow({ sync_token: "old" });
    world.settings.syncExpired = true;
    await sweep();
    expect(world.tables.calendar_settings![0]).toMatchObject({ sync_error: null });
    expect(world.tables.calendar_settings![0]!.sync_token).toMatch(/^sync-/);
  });

  it("gives the Calendar page Google's events (no titles for the team), and lets owners add, change and remove busy events", async () => {
    await connectGoogle();
    settingsRow({ extra_calendars: ["siddhesh@gmail.com"] });
    world.settings.calendarEvents = [
      { id: "temple", summary: "Puja at temple", start: { dateTime: "2026-11-03T10:00:00+05:30" }, end: { dateTime: "2026-11-03T11:00:00+05:30" }, htmlLink: "https://calendar.google.com/x" },
      { id: "open", summary: "Available", start: { date: "2026-11-08" }, end: { date: "2026-11-09" } },
    ];
    world.settings.otherBusy = { "siddhesh@gmail.com": [{ start: "2026-11-04T11:30:00Z", end: "2026-11-04T12:30:00Z" }] };
    const id = await bookAndPay(undefined, { startsAt: "2026-11-03T06:30:00.000Z" }); // its grey event isn't drawn twice

    const range = "?from=2026-11-02T00:00:00Z&to=2026-11-09T00:00:00Z";
    const owner = (await (await get(`/admin/calendar${range}`)).json()) as CalendarGoogleResponse;
    expect(owner.blocks.map((block) => [block.kind, block.title, block.source])).toEqual([
      ["busy", "Puja at temple", "booking"],
      ["available", "Available", "booking"],
      ["busy", null, "other"],
    ]);
    expect(owner.blocks[1]).toMatchObject({ allDay: true, start: "2026-11-07T18:30:00.000Z" });
    expect(owner.email).toBe("calendar@example.com");
    const team = (await (await get(`/admin/calendar${range}`, "team-token")).json()) as CalendarGoogleResponse;
    expect(team.blocks.map((block) => [block.title, block.link])).toEqual([
      [null, null],
      ["Available", null],
      [null, null],
    ]);
    expect((await get("/admin/calendar?from=2026-11-01T00:00:00Z&to=2027-01-15T00:00:00Z")).status).toBe(400);
    expect(bookingRow(id).request_event_id).toBeTruthy();

    const event = { title: "Family function", startsAt: "2026-11-05T11:30:00Z", endsAt: "2026-11-05T12:30:00Z" }; // Thursday 5–6 pm
    expect((await post("/admin/calendar/events", event, "team-token")).status).toBe(403);
    const added = ((await (await post("/admin/calendar/events", event, "owner-token")).json()) as CalendarEventResponse).block;
    expect(added).toMatchObject({ kind: "own", title: "Family function", start: "2026-11-05T11:30:00.000Z" });
    const thursday = await slotsOn("2026-11-05");
    expect(thursday).not.toContain("2026-11-05T11:30:00.000Z"); // 5 pm: the family function
    expect(thursday).toContain("2026-11-05T12:30:00.000Z"); // 6 pm

    const remove = (eventId: string) => app.request(`/api/admin/calendar/events/${eventId}`, { method: "DELETE", headers: { Authorization: "Bearer owner-token" } });
    const change = (eventId: string, body: object, token = "owner-token") =>
      app.request(`/api/admin/calendar/events/${eventId}`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const later = { title: "Family function (late)", startsAt: "2026-11-05T12:30:00Z", endsAt: "2026-11-05T13:45:00Z" }; // 6–7:15 pm
    expect((await change(added.id, later, "team-token")).status).toBe(403);
    expect(await errorCode(await change("temple", later))).toBe("not_own");
    expect(await errorCode(await change(added.id, { ...later, endsAt: later.startsAt }))).toBe("bad_request");
    const changed = ((await (await change(added.id, later)).json()) as CalendarEventResponse).block;
    expect(changed).toMatchObject({ id: added.id, kind: "own", title: "Family function (late)", start: "2026-11-05T12:30:00.000Z", end: "2026-11-05T13:45:00.000Z" });
    expect(await slotsOn("2026-11-05")).toContain("2026-11-05T11:30:00.000Z"); // 5 pm is open again

    expect(await errorCode(await remove("temple"))).toBe("not_own"); // changed in Google, not here
    expect((await remove(added.id)).status).toBe(200);
    expect(ownEvents("busy")).toEqual([]);
  });

  it("keeps \"Also invite\" and the other calendars to the owners", async () => {
    expect((await put("/admin/calendar/settings", { alsoInvite: ["Siddhesh@Gmail.com"], calendars: [] }, "team-token")).status).toBe(403);
    expect((await put("/admin/calendar/settings", { alsoInvite: ["not an email"], calendars: [] })).status).toBe(400);
    const saved = (await (await put("/admin/calendar/settings", { alsoInvite: ["Siddhesh@Gmail.com", "siddhesh@gmail.com"], calendars: ["siddhesh@gmail.com"] })).json()) as CalendarSettingsResponse;
    expect(saved).toMatchObject({ alsoInvite: ["siddhesh@gmail.com"], calendars: [{ id: "siddhesh@gmail.com", access: "unknown" }] });
  });
});

describe("plans and credits", () => {
  // Gold: 2 Career Consultations, and 1 of any of Prasna or Vastu; 6 months.
  const gold = {
    id: "0000000a-0000-4000-8000-00000000000a",
    name: { en: "Gold plan", hi: "गोल्ड प्लान" },
    description: null,
    ribbon: null,
    price_paise: 999_900,
    validity_count: 6,
    validity_unit: "months",
    lines: [
      { id: "career", services: ["career-consultation"], credits: 2 },
      { id: "pool", services: ["prasna-analysis", "vastu-shastra-consultation"], credits: 1 },
    ],
    shown: true,
    active: true,
    archived_at: null,
  };
  const assign = (overrides: Partial<AssignSubscriptionRequest> = {}, token = "owner-token") =>
    post(
      "/admin/subscriptions",
      { email: "Asha@Example.com", name: "Asha Patil", planId: gold.id, startDate: "2026-11-02", payment: { kind: "free" }, notify: true, ...overrides } satisfies AssignSubscriptionRequest,
      token,
    );
  const creditBooking = (overrides: Partial<CreditBookingRequest> = {}): CreditBookingRequest => ({
    service: "career-consultation",
    startsAt: TUESDAY_10,
    locale: "en",
    contact: { name: "Asha Patil", phone: "+919876543210" },
    details: { birth },
    ...overrides,
  });
  const subscribed = async (overrides: Partial<AssignSubscriptionRequest> = {}) =>
    ((await (await assign(overrides)).json()) as AssignSubscriptionResponse).subscriptionId;

  const buyPlan = async (overrides: Record<string, unknown> = {}) =>
    post("/plans/order", { planId: gold.id, locale: "en", contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" }, ...overrides });
  const payPlan = async (order: PlanOrderResponse, paymentId = "pay_PLAN0001") => {
    const orderId = (order.checkout as { orderId: string }).orderId;
    const signature = await hmacHex("razorpay-secret", `${orderId}|${paymentId}`);
    return (await (await post("/plans/verify", { orderId: order.orderId, result: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } })).json()) as PlanOrderStatusResponse;
  };

  beforeEach(() => {
    world.tables.subscription_plans!.push({ ...gold });
  });

  it("a plan given as paid directly keeps how it was paid and its reference, for invoices", async () => {
    const id = await subscribed({ payment: { kind: "outside", amountPaise: 999_900, method: "bank_transfer", reference: " IMPS  412345678901 " } });
    expect(world.tables.client_subscriptions!.find((row) => row.id === id)).toMatchObject({ paid_by: "outside", amount_paise: 999_900, paid_via: "bank_transfer", paid_reference: "IMPS 412345678901" });
    // Neither is required; a complimentary plan has none.
    const plain = await subscribed({ email: "ravi@example.com", payment: { kind: "outside", amountPaise: 999_900 } });
    expect(world.tables.client_subscriptions!.find((row) => row.id === plain)).toMatchObject({ paid_via: null, paid_reference: null });
    const gift = await subscribed({ email: "meera@example.com" });
    expect(world.tables.client_subscriptions!.find((row) => row.id === gift)?.paid_via).toBeUndefined();
    const cheque = { kind: "outside", amountPaise: 999_900, method: "cheque" } as unknown as AssignSubscriptionRequest["payment"];
    expect((await assign({ email: "neha@example.com", payment: cheque })).status).toBe(400);
  });

  it("a client buys a plan online: it's paid for, and the plan is theirs at once", async () => {
    const order = (await (await buyPlan()).json()) as PlanOrderResponse;
    expect(order.amountPaise).toBe(999_900);
    expect(await payPlan(order)).toMatchObject({ state: "paid", plan: "Gold plan" });
    const sub = world.tables.client_subscriptions!.find((row) => row.email === "asha@example.com")!;
    expect(sub).toMatchObject({ source: "purchased", paid_by: "online", amount_paise: 999_900, plan_id: gold.id, status: "active" });
    // From midnight India time today, for 6 months.
    expect(sub.starts_at).toBe("2026-11-01T18:30:00.000Z");
    expect(sub.ends_at).toBe("2027-05-01T18:30:00.000Z");
    expect(world.tables.plan_orders!.find((row) => row.id === order.orderId)).toMatchObject({ status: "paid", subscription_id: sub.id });
    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "asha@example.com", key: `plan-${sub.id}` });
    expect(email.html).toContain("Thank you for choosing");
  });

  it("buying a plan you already run renews it, starting the day after the current one ends", async () => {
    await subscribed({ notify: false });
    const order = (await (await buyPlan()).json()) as PlanOrderResponse;
    expect(await payPlan(order)).toMatchObject({ state: "paid" });
    const subs = world.tables.client_subscriptions!.filter((row) => row.plan_id === gold.id && row.email === "asha@example.com");
    expect(subs).toHaveLength(2);
    const renewal = subs.find((row) => row.source === "purchased")!;
    // The running plan ends at this instant (exclusive); the renewal starts then, so nothing overlaps.
    expect(renewal.starts_at).toBe("2027-05-01T18:30:00.000Z");
  });

  it("online purchase needs online booking, a gateway and the shown price", async () => {
    expect(await errorCode(await buyPlan({ expectPaise: 1 }))).toBe("price_changed");
    world.tables.site_content!.push({ key: "booking", draft: {}, published: { mode: "whatsapp" } });
    expect(await errorCode(await buyPlan())).toBe("not_configured");
  });

  it("GET /plans lists only the plans shown on the website, with each one's Worth", async () => {
    // One not shown, one switched off, one archived - all stay off the public list.
    world.tables.subscription_plans!.push({ ...gold, id: "0000000b-0000-4000-8000-00000000000b", name: { en: "Hidden" }, shown: false });
    world.tables.subscription_plans!.push({ ...gold, id: "0000000c-0000-4000-8000-00000000000c", name: { en: "Off" }, active: false });
    world.tables.subscription_plans!.push({ ...gold, id: "0000000d-0000-4000-8000-00000000000d", name: { en: "Archived" }, archived_at: "2026-10-01T00:00:00Z" });
    const { plans } = (await (await app.request("/api/plans")).json()) as PublicPlansResponse;
    expect(plans.map((plan) => plan.name.en)).toEqual(["Gold plan"]);
    // Worth = 2 × Career (₹3,299) + 1 × the cheaper pool option (Prasna, ₹1,599).
    expect(plans[0]).toMatchObject({ pricePaise: 999_900, worthPaise: 819_700, validity: { count: 6, unit: "months" } });
    expect(plans[0]?.lines).toHaveLength(2);
    expect(plans[0]?.offer).toBeNull();
  });

  it("GET /plans uses Siddhesh's typed Worth over today's prices when he set one", async () => {
    world.tables.subscription_plans![0]!.worth_paise = 1_499_900;
    const { plans } = (await (await app.request("/api/plans")).json()) as PublicPlansResponse;
    // The typed Worth wins; the suggestion (819,700) is ignored.
    expect(plans[0]?.worthPaise).toBe(1_499_900);
  });

  it("GET /plans shows a plans-scope sale on each plan (a display discount)", async () => {
    world.tables.offers!.push({
      id: crypto.randomUUID(),
      name: "New year on plans",
      kind: "sale",
      code: null,
      discount_type: "percent",
      percent: 20,
      max_discount_paise: null,
      flat_paise: null,
      services: null,
      applies_to: "plans",
      audience: "all",
      tag_id: null,
      chosen: [],
      starts_at: "2026-11-01T00:00:00+05:30",
      ends_at: "2026-11-30T00:00:00+05:30",
      max_uses: null,
      per_client: null,
      banner: false,
      paused: false,
      archived_at: null,
    });
    const { plans } = (await (await app.request("/api/plans")).json()) as PublicPlansResponse;
    // 20% of ₹9,999 = ₹1,999.80, rounded to whole rupees → ₹2,000.
    expect(plans[0]?.offer).toEqual({ label: "New year on plans", offPaise: 200_000 });
  });

  it("an owner assigns a plan: theirs at once, recorded with who, and emailed with everything it includes", async () => {
    const response = await assign({ credits: [{ lineId: "career", credits: 3 }], note: "Welcome to the family" });
    expect(response.status).toBe(200);
    const id = ((await response.json()) as AssignSubscriptionResponse).subscriptionId;
    const row = world.tables.client_subscriptions!.find((item) => item.id === id)!;
    expect(row).toMatchObject({ email: "asha@example.com", contact_name: "Asha Patil", source: "assigned", paid_by: "free", amount_paise: 0, assigned_by: "user-owner" });
    // From midnight India time on the first day, 6 months.
    expect(row.starts_at).toBe("2026-11-01T18:30:00.000Z");
    expect(row.ends_at).toBe("2027-05-01T18:30:00.000Z");
    expect((row.snapshot as { lines: { credits: number }[] }).lines.map((line) => line.credits)).toEqual([3, 1]);
    expect(world.tables.subscription_events!.find((event) => event.subscription_id === id)).toMatchObject({ kind: "granted", by_user: "user-owner", note: "Welcome to the family" });
    const email = world.emails.at(-1)!;
    expect(email).toMatchObject({ to: "asha@example.com", subject: "Your Gold plan is ready", key: `plan-${id}` });
    expect(email.html).toContain("What&#39;s included");
    expect(email.html).toContain("3 × Career Consultation");
    expect(email.html).toContain("1 of any of: Prasna Analysis, Vastu-Shastra Consultation");
    // The consultations are a bullet list now, not one run-on line.
    expect(email.html).not.toContain("3 × Career Consultation · 1 of any of");
    expect(email.text).toContain("Payment: A gift from Siddhesh");
    expect(email.html).toContain("1 May 2027");
  });

  it("giving a plan to a new email gives them an account, noted as added", async () => {
    await subscribed({ notify: false });
    expect(addedProfiles()).toEqual([expect.objectContaining({ email: "asha@example.com", full_name: "Asha Patil", added_by: "user-owner" })]);
  });

  it("won't give the same plan twice while it's running, but a renewal starting later is fine", async () => {
    await subscribed();
    const overlap = await assign({ startDate: "2027-01-01" });
    expect(await errorCode(overlap)).toBe("plan_already_active");
    // Nothing was created or emailed for the blocked second copy.
    expect(world.tables.client_subscriptions!.filter((row) => row.plan_id === gold.id)).toHaveLength(1);
    expect(world.emails).toHaveLength(1);
    // A renewal starting the day after it ends doesn't overlap, so it goes through.
    expect((await assign({ startDate: "2027-05-02" })).status).toBe(200);
    expect(world.tables.client_subscriptions!.filter((row) => row.plan_id === gold.id)).toHaveLength(2);
  });

  it("assigning: owners only, a live plan, and dates that make sense", async () => {
    expect(await errorCode(await assign({}, "team-token"))).toBe("owner_only");
    expect((await assign({}, "client-token")).status).toBe(403);
    expect(await errorCode(await assign({ lastDate: "2026-10-01" }))).toBe("bad_dates");
    world.tables.subscription_plans![0]!.active = false;
    expect(await errorCode(await assign())).toBe("unknown_plan");
    expect(world.emails).toHaveLength(0);
  });

  it("a paid-directly plan keeps its amount and says what was paid", async () => {
    const id = await subscribed({ payment: { kind: "outside", amountPaise: 899_900 }, lastDate: "2027-01-31", notify: true });
    expect(world.tables.client_subscriptions!.find((item) => item.id === id)).toMatchObject({ paid_by: "outside", amount_paise: 899_900, ends_at: "2027-01-31T18:30:00.000Z" });
    expect(world.emails.at(-1)?.text).toContain("Payment: ₹8,999, paid");
  });

  it("a client books with a credit even while clients book on WhatsApp, and the request reaches Siddhesh", async () => {
    await subscribed({ notify: false });
    world.tables.site_content!.push({ key: "booking", draft: {}, published: { mode: "whatsapp" } });
    const times = (await (await app.request("/api/subscriptions/availability?service=career-consultation", { headers: { Authorization: "Bearer client-token" } })).json()) as CreditAvailabilityResponse;
    expect(times.days.some((day) => day.slots.includes(TUESDAY_10))).toBe(true);
    expect(times.plans).toEqual([expect.objectContaining({ name: "Gold plan", left: 2 })]);

    const response = await post("/subscriptions/book", creditBooking(), "client-token");
    expect(response.status).toBe(200);
    const { bookingId, free } = (await response.json()) as FreeRequestResponse;
    expect(free).toBe(true);
    expect(bookingRow(bookingId)).toMatchObject({ status: "awaiting_approval", paid_by: "subscription", subscription_line: "career", plan_label: "Gold plan", amount_paise: 0, user_id: "user-client" });
    expect(historyOf(bookingId)).toContainEqual(["plan_credit", "Gold plan"]);
    expect(world.emails.find((email) => email.to === "asha@example.com")?.html).toContain("covered by your Gold plan");
    expect(world.emails.find((email) => email.to === "owner@example.com")?.html).toContain("a credit of their Gold plan");
    // Its status page says how it's covered.
    const page = (await (await app.request(`/api/bookings/${bookingId}`)).json()) as BookingResponse;
    expect(page.booking.plan).toBe("Gold plan");
  });

  it("the normal checkout waives the price when the email has a covering credit, and books with the credit", async () => {
    await subscribed({ notify: false });
    // The quote for that email and time says it's covered: nothing to pay.
    const quote = (await (await post("/bookings/quote", { service: "career-consultation", email: "asha@example.com", startsAt: TUESDAY_10 })).json()) as QuoteResponse;
    expect(quote.payPaise).toBe(0);
    expect(quote.credit).toEqual({ plan: "Gold plan" });
    // A different email has no credit, so it's priced as usual.
    const plain = (await (await post("/bookings/quote", { service: "career-consultation", email: "ravi@example.com", startsAt: TUESDAY_10 })).json()) as QuoteResponse;
    expect(plain.credit).toBeNull();
    expect(plain.payPaise).toBeGreaterThan(0);
    // Ordering books it with the credit: a free request, paid by subscription, and no gateway order.
    const placed = await post("/bookings/order", { ...order({ contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" } }), expectPaise: 0 });
    expect(placed.status).toBe(200);
    const { free, bookingId } = (await placed.json()) as FreeRequestResponse;
    expect(free).toBe(true);
    expect(bookingRow(bookingId)).toMatchObject({ paid_by: "subscription", subscription_line: "career", plan_label: "Gold plan", amount_paise: 0, user_id: null });
    expect(world.razorpay).toHaveLength(0);
  });

  it("uses the line for that consultation, refuses when the credits are used up, and gives a declined one back", async () => {
    await subscribed({ credits: [{ lineId: "career", credits: 1 }], notify: false });
    const first = (await (await post("/subscriptions/book", creditBooking(), "client-token")).json()) as FreeRequestResponse;
    const again = await post("/subscriptions/book", creditBooking({ startsAt: "2026-11-03T06:30:00.000Z" }), "client-token");
    expect(again.status).toBe(409);
    expect(await errorCode(again)).toBe("no_credit");

    const declined = (await (await post(`/admin/bookings/${first.bookingId}/decline`, {}, "owner-token")).json()) as OwnerActionResponse;
    expect(declined.booking.status).toBe("declined");
    expect(world.emails.at(-1)?.html).toContain("The credit is back in your Gold plan");
    expect((await post("/subscriptions/book", creditBooking({ startsAt: "2026-11-03T06:30:00.000Z" }), "client-token")).status).toBe(200);
  });

  it("Siddhesh confirms a client's credit request: nothing is charged, and the credit counts as used", async () => {
    const id = await subscribed({ credits: [{ lineId: "career", credits: 1 }], notify: false });
    const { bookingId } = (await (await post("/subscriptions/book", creditBooking(), "client-token")).json()) as FreeRequestResponse;
    const response = await post(`/admin/bookings/${bookingId}/confirm`, {}, "owner-token");
    expect(response.status).toBe(200);
    const { booking } = (await response.json()) as OwnerActionResponse;
    expect(booking.status).toBe("confirmed");
    expect(booking.plan).toBe("Gold plan");
    expect(bookingRow(bookingId)).toMatchObject({ status: "confirmed", paid_by: "subscription", subscription_id: id, amount_paise: 0 });
    // No gateway was asked for anything, and no payment exists.
    expect(world.razorpay).toHaveLength(0);
    expect(world.tables.payments!.filter((row) => row.booking_id === bookingId)).toHaveLength(0);
    expect(historyOf(bookingId)).toContainEqual(["confirmed", null]);
    const confirmed = world.emails.at(-1)!;
    expect(confirmed.to).toBe("asha@example.com");
    expect(confirmed.html).toContain("1 credit of your Gold plan");
    // The plan's one Career credit is now used: another request is refused.
    expect(await errorCode(await post("/subscriptions/book", creditBooking({ startsAt: "2026-11-03T06:30:00.000Z" }), "client-token"))).toBe("no_credit");
  });

  it("a credit request is confirmed at another time, even after the plan's last day (Siddhesh decides)", async () => {
    await subscribed({ lastDate: "2026-11-04", notify: false });
    const { bookingId } = (await (await post("/subscriptions/book", creditBooking(), "client-token")).json()) as FreeRequestResponse;
    const later = "2026-11-10T04:30:00.000Z";
    const response = await post(`/admin/bookings/${bookingId}/confirm`, { startsAt: later }, "owner-token");
    expect(response.status).toBe(200);
    expect(bookingRow(bookingId)).toMatchObject({ status: "confirmed", starts_at: later, paid_by: "subscription" });
    expect(historyOf(bookingId)).toContainEqual(["confirmed_new_time", TUESDAY_10]);
  });

  it("a guest's credit request made by email is confirmed the same way", async () => {
    await subscribed({ notify: false });
    const { bookingId } = (await (await post("/subscriptions/book-by-email", { ...creditBooking(), email: "asha@example.com" })).json()) as FreeRequestResponse;
    expect((await post(`/admin/bookings/${bookingId}/confirm`, {}, "owner-token")).status).toBe(200);
    expect(bookingRow(bookingId)).toMatchObject({ status: "confirmed", user_id: null, paid_by: "subscription" });
  });

  it("a cancelled plan takes no new bookings, but a request already waiting can still be confirmed", async () => {
    const id = await subscribed({ notify: false });
    const { bookingId } = (await (await post("/subscriptions/book", creditBooking(), "client-token")).json()) as FreeRequestResponse;
    world.tables.client_subscriptions!.find((row) => row.id === id)!.status = "cancelled";
    expect(await errorCode(await post("/subscriptions/book", creditBooking({ startsAt: "2026-11-03T06:30:00.000Z" }), "client-token"))).toBe("no_credit");
    expect(await errorCode(await post("/subscriptions/book-by-email", { ...creditBooking({ startsAt: "2026-11-03T06:30:00.000Z" }), email: "asha@example.com" }))).toBe("no_credit");
    expect((await post(`/admin/bookings/${bookingId}/confirm`, {}, "owner-token")).status).toBe(200);
    expect(bookingRow(bookingId).status).toBe("confirmed");
  });

  it("a client can't cancel a credit booking themselves; it's changed through Siddhesh", async () => {
    await subscribed({ notify: false });
    const { bookingId } = (await (await post("/subscriptions/book", creditBooking(), "client-token")).json()) as FreeRequestResponse;
    expect(await errorCode(await post(`/bookings/${bookingId}/cancel`, {}, "client-token"))).toBe("cannot_cancel");
    await post(`/admin/bookings/${bookingId}/confirm`, {}, "owner-token");
    expect(await errorCode(await post(`/bookings/${bookingId}/cancel`, {}, "client-token"))).toBe("cannot_cancel");
    expect(bookingRow(bookingId).status).toBe("confirmed");
  });

  it("a pool line covers any of its consultations; others aren't covered", async () => {
    await subscribed({ notify: false });
    const vastu = await post("/subscriptions/book", creditBooking({ service: "vastu-shastra-consultation", details: { address: "Pusad" } }), "client-token");
    expect(vastu.status).toBe(200);
    expect(bookingRow(((await vastu.json()) as FreeRequestResponse).bookingId).subscription_line).toBe("pool");
    const none = await post("/subscriptions/book", creditBooking({ service: "match-making", details: { birth, partner: birth } }), "client-token");
    expect(await errorCode(none)).toBe("no_credit");
    expect(((await none.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? "not_covered").toBe("not_covered");
  });

  it("a plan pool can hold a combo as well as singles, and a credit books the combo", async () => {
    // A combo in the catalog, and a plan whose one pool holds a single and that combo.
    world.tables.site_content!.push({ key: "services", published: { items: { "family-pack": { priceInr: 9999, durationMinutes: 45, categories: ["life"], icon: "chart", combo: { consultations: 3, form: [] } } } } });
    world.tables.subscription_plans!.push({ ...gold, id: "0000000e-0000-4000-8000-00000000000e", name: { en: "Mix plan" }, lines: [{ id: "any", services: ["career-consultation", "family-pack"], credits: 2 }] });
    await post(
      "/admin/subscriptions",
      { email: "Asha@Example.com", name: "Asha Patil", planId: "0000000e-0000-4000-8000-00000000000e", startDate: "2026-11-02", payment: { kind: "free" }, notify: false } satisfies AssignSubscriptionRequest,
      "owner-token",
    );

    // The combo is covered: availability returns its form and the covering plan.
    const times = (await (await app.request("/api/subscriptions/availability?service=family-pack", { headers: { Authorization: "Bearer client-token" } })).json()) as CreditAvailabilityResponse;
    expect(times.plans).toEqual([expect.objectContaining({ name: "Mix plan", left: 2 })]);

    // Booking the combo with a credit works (no payment), uses the pool line, and keeps the combo on the booking.
    const response = await post("/subscriptions/book", creditBooking({ service: "family-pack", details: { answers: {} } }), "client-token");
    expect(response.status).toBe(200);
    const { bookingId, free } = (await response.json()) as FreeRequestResponse;
    expect(free).toBe(true);
    expect(bookingRow(bookingId)).toMatchObject({ status: "awaiting_approval", paid_by: "subscription", subscription_line: "any", plan_label: "Mix plan", amount_paise: 0 });
    expect(bookingRow(bookingId).combo).toBeTruthy();
  });

  it("books a free credit by email with no sign-in (the public path)", async () => {
    await subscribed({ notify: false });
    // Covered check by email, no token.
    const covered = (await (await app.request("/api/subscriptions/covered?service=career-consultation&email=asha@example.com")).json()) as CreditAvailabilityResponse;
    expect(covered.plans).toEqual([expect.objectContaining({ name: "Gold plan", left: 2 })]);
    expect(covered.asks).toBe("birth");

    // Booking by email, no token: a guest request (no user_id) that uses the credit.
    const response = await post("/subscriptions/book-by-email", { ...creditBooking(), email: "Asha@Example.com" });
    expect(response.status).toBe(200);
    const { bookingId, free } = (await response.json()) as FreeRequestResponse;
    expect(free).toBe(true);
    expect(bookingRow(bookingId)).toMatchObject({ status: "awaiting_approval", paid_by: "subscription", plan_label: "Gold plan", user_id: null, contact_email: "asha@example.com" });
  });

  it("the public email path refuses a junk email or an uncovered one", async () => {
    await subscribed({ notify: false });
    expect((await app.request("/api/subscriptions/covered?service=career-consultation&email=not-an-email")).status).toBe(400);
    expect(await errorCode(await app.request("/api/subscriptions/covered?service=career-consultation&email=nobody@example.com"))).toBe("no_credit");
  });

  it("needs a signed-in client whose own plan it is", async () => {
    expect((await post("/subscriptions/book", creditBooking(), undefined)).status).toBe(401);
    expect(await errorCode(await post("/subscriptions/book", creditBooking(), "client-token"))).toBe("no_credit");
    expect((await app.request("/api/subscriptions/availability?service=career-consultation", { headers: { Authorization: "Bearer client-token" } })).status).toBe(409);
  });

  it("refuses a time after the plan ends", async () => {
    await subscribed({ lastDate: "2026-11-02", notify: false });
    const late = await post("/subscriptions/book", creditBooking(), "client-token");
    expect(await errorCode(late)).toBe("no_credit");
  });

  it("the sweep sends the expiry emails once each: ending soon, nudge, ended", async () => {
    const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
    // A plan ending in 20 days with a credit left → "ending soon" and a nudge aren't both due at once; test ending then ended.
    world.tables.client_subscriptions!.push({
      id: "00000000-0000-4000-8000-0000000000e1",
      email: "asha@example.com",
      contact_name: "Asha",
      locale: "en",
      snapshot: { name: { en: "Gold plan" }, lines: [{ id: "career", services: ["career-consultation"], credits: 2 }], validity: { count: 6, unit: "months" } },
      starts_at: new Date(clock - 170 * 86_400_000).toISOString(),
      ends_at: new Date(clock + 20 * 86_400_000).toISOString(),
      status: "active",
      source: "assigned",
      paid_by: "free",
      amount_paise: 0,
      notices_sent: [],
    });
    expect((await sweep()).planNotices).toBe(1);
    const ending = world.emails.at(-1)!;
    expect(ending.to).toBe("asha@example.com");
    expect(ending.subject).toContain("Gold plan ends");
    expect(ending.html).toContain("2 session");
    // The nudge (unused credits, within 20 days, >2 days left) goes on the next run.
    expect((await sweep()).planNotices).toBe(1);
    expect(world.emails.at(-1)?.subject).toContain("still have sessions");
    // Nothing more while it still runs.
    expect((await sweep()).planNotices).toBe(0);
    // Once it has ended, the "ended" email goes once.
    world.tables.client_subscriptions!.at(-1)!.ends_at = new Date(clock - 86_400_000).toISOString();
    expect((await sweep()).planNotices).toBe(1);
    expect(world.emails.at(-1)?.subject).toContain("has ended");
    expect((await sweep()).planNotices).toBe(0);
  });

  describe("credits without a plan (credit packs)", () => {
    const gift = (overrides: Partial<GiveCreditsRequest> = {}): GiveCreditsRequest => ({
      email: "Asha@Example.com",
      name: "Asha Patil",
      lines: [
        { id: "l1", services: ["career-consultation"], credits: 2 },
        { id: "l2", services: ["prasna-analysis", "vastu-shastra-consultation"], credits: 1 },
      ],
      startDate: "2026-11-02",
      lastDate: "2027-01-31",
      payment: { kind: "free" },
      notify: true,
      ...overrides,
    });
    const give = (overrides: Partial<GiveCreditsRequest> = {}, token = "owner-token") => post("/admin/credits", gift(overrides), token);
    const given = async (overrides: Partial<GiveCreditsRequest> = {}, token = "owner-token") => ((await (await give(overrides, token)).json()) as AssignSubscriptionResponse).subscriptionId;

    it("gives credits with no plan behind them, named \"Session credits\" in each language, emailed with what they cover", async () => {
      const id = await given({ note: "For your family" });
      const row = world.tables.client_subscriptions!.find((item) => item.id === id)!;
      expect(row).toMatchObject({ email: "asha@example.com", contact_name: "Asha Patil", kind: "credits", plan_id: null, source: "assigned", paid_by: "free", amount_paise: 0, assigned_by: "user-owner" });
      // From midnight India time on the first day to midnight after the last.
      expect(row.starts_at).toBe("2026-11-01T18:30:00.000Z");
      expect(row.ends_at).toBe("2027-01-31T18:30:00.000Z");
      expect(row.snapshot).toEqual({
        name: { en: "Session credits", hi: "सत्र क्रेडिट", mr: "सत्र क्रेडिट" },
        lines: gift().lines,
        validity: { count: 91, unit: "days" },
      });
      expect(world.tables.subscription_events!.find((event) => event.subscription_id === id)).toMatchObject({ kind: "granted", note: "For your family" });
      expect(addedProfiles()).toEqual([expect.objectContaining({ email: "asha@example.com", full_name: "Asha Patil" })]);
      const email = world.emails.at(-1)!;
      expect(email).toMatchObject({ to: "asha@example.com", subject: "Siddhesh has added sessions for you", key: `credits-${id}` });
      expect(email.html).toContain("2 × Career Consultation");
      expect(email.html).toContain("1 of any of: Prasna Analysis, Vastu-Shastra Consultation");
      expect(email.text).not.toContain("Name: Session credits"); // the default name says nothing the title doesn't
      expect(email.text).toContain("Payment: A gift from Siddhesh");
      expect(email.html).toContain("31 January 2027");
      expect(email.html).not.toContain("renew");
    });

    it("keeps Siddhesh's label, and what was paid directly", async () => {
      const id = await given({ label: "Diwali gift", locale: "hi", payment: { kind: "outside", amountPaise: 300_000, method: "upi", reference: "UPI 123" } });
      expect(world.tables.client_subscriptions!.find((item) => item.id === id)).toMatchObject({
        snapshot: expect.objectContaining({ name: { en: "Diwali gift" } }),
        paid_by: "outside",
        amount_paise: 300_000,
        paid_via: "upi",
        paid_reference: "UPI 123",
        locale: "hi",
      });
      const email = world.emails.at(-1)!;
      expect(email.subject).toBe("सिद्धेश जी ने आपके लिए सत्र जोड़े हैं");
      expect(email.html).toContain("Diwali gift");
    });

    it("a client books with them like a plan's credits, and Siddhesh confirms", async () => {
      await given({ lines: [{ id: "l1", services: ["career-consultation"], credits: 1 }], notify: false });
      const times = (await (await app.request("/api/subscriptions/availability?service=career-consultation", { headers: { Authorization: "Bearer client-token" } })).json()) as CreditAvailabilityResponse;
      expect(times.plans).toEqual([expect.objectContaining({ name: "Session credits", left: 1 })]);
      const { bookingId } = (await (await post("/subscriptions/book", creditBooking(), "client-token")).json()) as FreeRequestResponse;
      expect(bookingRow(bookingId)).toMatchObject({ paid_by: "subscription", plan_label: "Session credits", subscription_line: "l1" });
      expect((await post(`/admin/bookings/${bookingId}/confirm`, {}, "owner-token")).status).toBe(200);
      expect(await errorCode(await post("/subscriptions/book", creditBooking({ startsAt: "2026-11-03T06:30:00.000Z" }), "client-token"))).toBe("no_credit");
    });

    it("a client may hold several packs at once", async () => {
      await given({ notify: false });
      expect((await give({ notify: false })).status).toBe(200);
      expect(world.tables.client_subscriptions!.filter((row) => row.kind === "credits")).toHaveLength(2);
    });

    it("the team gives complimentary credits only; clients can't give any", async () => {
      expect((await give({ notify: false }, "team-token")).status).toBe(200);
      expect(await errorCode(await give({ payment: { kind: "outside", amountPaise: 100_000 } }, "team-token"))).toBe("owner_only");
      expect((await give({}, "client-token")).status).toBe(403);
      expect(world.tables.client_subscriptions!).toHaveLength(1);
    });

    it("needs known consultations and sensible dates", async () => {
      expect(await errorCode(await give({ lines: [{ id: "l1", services: ["no-such-thing"], credits: 1 }] }))).toBe("bad_lines");
      expect(await errorCode(await give({ lines: [] }))).toBe("bad_request");
      expect(await errorCode(await give({ lines: [{ id: "l1", services: ["career-consultation"], credits: 0 }] }))).toBe("bad_request");
      expect(await errorCode(await give({ lastDate: "2026-10-31" }))).toBe("bad_dates");
      expect(await errorCode(await give({ startDate: "2026-11-05", lastDate: "2026-11-04" }))).toBe("bad_dates");
      expect(await errorCode(await give({ lastDate: "2030-01-01" }))).toBe("bad_dates");
      expect(await errorCode(await give({ lastDate: undefined } as unknown as Partial<GiveCreditsRequest>))).toBe("bad_request");
      expect(world.tables.client_subscriptions!).toHaveLength(0);
      expect(world.emails).toHaveLength(0);
    });

    it("its expiry emails speak of sessions and credits, with no renewing", async () => {
      const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
      const id = await given({ notify: false });
      const row = world.tables.client_subscriptions!.find((item) => item.id === id)!;
      row.notices_sent = [];
      row.starts_at = new Date(clock - 60 * 86_400_000).toISOString();
      row.ends_at = new Date(clock + 5 * 86_400_000).toISOString();
      expect((await sweep()).planNotices).toBe(1);
      const ending = world.emails.at(-1)!;
      expect(ending.subject).toContain("Your sessions can be used until");
      expect(ending.html).toContain("message Siddhesh");
      expect(ending.html).not.toContain("renew");
      row.ends_at = new Date(clock - 86_400_000).toISOString();
      expect((await sweep()).planNotices).toBe(1);
      expect(world.emails.at(-1)?.subject).toBe("Your credits have ended");
    });
  });

  describe("a payment link for credits", () => {
    const linkGift = (overrides: Partial<GiveCreditsRequest> = {}): GiveCreditsRequest => ({
      email: "Asha@Example.com",
      name: "Asha Patil",
      label: "Diwali sessions",
      lines: [{ id: "l1", services: ["career-consultation"], credits: 2 }],
      startDate: "2026-11-02",
      lastDate: "2027-01-31",
      payment: { kind: "link", amountPaise: 499_900, payBy: new Date(clock + 48 * HOUR).toISOString() },
      note: "As we discussed",
      notify: true,
      ...overrides,
    });
    const sendLink = (overrides: Partial<GiveCreditsRequest> = {}, token = "owner-token") => post("/admin/credits", linkGift(overrides), token);
    const linked = async (overrides: Partial<GiveCreditsRequest> = {}) => ((await (await sendLink(overrides)).json()) as GiveCreditsResponse).link!;
    const linkPage = async (id: string, check = false) => (await (await app.request(`/api/plans/link/${id}${check ? "?check=1" : ""}`)).json()) as CreditLinkResponse;
    const checkout = (id: string) => app.request(`/api/plans/link/${id}/checkout`);
    const orderOf = (id: string) => world.tables.plan_orders!.find((row) => row.id === id)!;
    const payLink = async (id: string, paymentId = "pay_CRED0001") => {
      const opened = (await (await checkout(id)).json()) as CreditLinkCheckoutResponse;
      const orderId = (opened.checkout as { orderId: string }).orderId;
      const signature = await hmacHex("razorpay-secret", `${orderId}|${paymentId}`);
      return (await (await post("/plans/verify", { orderId: id, result: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } })).json()) as PlanOrderStatusResponse;
    };
    const webhook = async (body: object) => {
      const event = JSON.stringify(body);
      await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    };
    const packsOf = (email: string) => world.tables.client_subscriptions!.filter((row) => row.email === email);

    it("sends a link: nothing is theirs until paid, and the email says what to pay, by when, with a Pay button", async () => {
      const link = await linked();
      expect(link.url).toBe(`https://vidhilikhit.example/en/plans/pay/?id=${link.id}`);
      expect(packsOf("asha@example.com")).toEqual([]);
      expect(orderOf(link.id)).toMatchObject({
        kind: "credits",
        plan_id: null,
        email: "asha@example.com",
        contact_name: "Asha Patil",
        amount_paise: 499_900,
        status: "created",
        made_by: "user-owner",
        note: "As we discussed",
        starts_at: "2026-11-01T18:30:00.000Z",
        ends_at: "2027-01-31T18:30:00.000Z",
        pay_by: new Date(clock + 48 * HOUR).toISOString(),
      });
      expect(addedProfiles()).toEqual([expect.objectContaining({ email: "asha@example.com", full_name: "Asha Patil" })]);
      const email = world.emails.at(-1)!;
      expect(email).toMatchObject({ to: "asha@example.com", subject: "Sessions with Siddhesh, yours once you pay", key: `credits-link-${link.id}` });
      expect(email.html).toContain(link.url);
      expect(email.text).toContain("Name: Diwali sessions");
      expect(email.text).toContain("To pay: ₹4,999");
      expect(email.text).toContain("Pay by: Wednesday, 4 November 2026");
      expect(email.html).toContain("2 × Career Consultation");
      expect(await linkPage(link.id)).toMatchObject({
        state: "waiting",
        label: "Diwali sessions",
        contactName: "Asha Patil",
        amountPaise: 499_900,
        lines: [{ credits: 2, services: ["career-consultation"] }],
      });
      // The default name isn't a label.
      expect((await linkPage((await linked({ label: undefined, email: "ravi@example.com" })).id)).label).toBeNull();
    });

    it("paying makes them the client's credit pack, once, and Siddhesh hears it was paid", async () => {
      const link = await linked();
      expect(await payLink(link.id)).toMatchObject({ state: "paid", plan: "Diwali sessions" });
      const [pack] = packsOf("asha@example.com");
      expect(pack).toMatchObject({ kind: "credits", plan_id: null, source: "assigned", paid_by: "online", amount_paise: 499_900, assigned_by: "user-owner", note: "As we discussed", status: "active" });
      expect(orderOf(link.id)).toMatchObject({ status: "paid", subscription_id: pack!.id, provider_payment_id: "pay_CRED0001" });
      expect(world.tables.subscription_events!.filter((event) => event.subscription_id === pack!.id)).toEqual([expect.objectContaining({ kind: "granted", by_user: "user-owner" })]);
      const client = world.emails.find((email) => email.key === `credits-${pack!.id}`)!;
      expect(client.to).toBe("asha@example.com");
      expect(client.text).toContain("Payment: ₹4,999, paid");
      const owner = world.emails.find((email) => email.to === "owner@example.com")!;
      expect(owner.subject).toBe("Paid: Asha Patil, Diwali sessions");
      expect(owner.html).toContain(`/dashboard/subscription/?id=${pack!.id}`);
      // The webhook arrives too: nothing twice.
      const sent = world.emails.length;
      await webhook({ event: "payment.captured", payload: { payment: { entity: { id: "pay_CRED0001", order_id: orderOf(link.id).provider_order_id, method: "upi" } } } });
      expect(packsOf("asha@example.com")).toHaveLength(1);
      expect(world.emails).toHaveLength(sent);
      expect((await linkPage(link.id)).state).toBe("paid");
      expect(await errorCode(await checkout(link.id))).toBe("not_payable");
    });

    it("the webhook alone gives them; back on the page, it asks the gateway when nothing has said so", async () => {
      const first = await linked();
      await webhook({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_CRED0002", order_id: orderOf(first.id).provider_order_id, method: "card" } } } });
      expect(packsOf("asha@example.com")).toHaveLength(1);
      expect((await linkPage(first.id)).state).toBe("paid");

      const second = await linked({ email: "ravi@example.com", name: "Ravi" });
      world.settings.orderPayments[orderOf(second.id).provider_order_id as string] = [{ id: "pay_CRED0003", status: "captured", method: "upi", created_at: 1 }];
      expect((await linkPage(second.id)).state).toBe("waiting"); // only asked when the page says it's back from paying
      expect((await linkPage(second.id, true)).state).toBe("paid");
      expect(packsOf("ravi@example.com")).toHaveLength(1);
    });

    it("a failed attempt can be tried again until the time to pay by; after it, the link has expired", async () => {
      const link = await linked();
      await webhook({ event: "payment.failed", payload: { payment: { entity: { id: "pay_CREDFAIL", order_id: orderOf(link.id).provider_order_id, error_description: "Card declined." } } } });
      expect((await linkPage(link.id)).state).toBe("failed");
      expect((await checkout(link.id)).status).toBe(200);
      expect((await linkPage(link.id)).state).toBe("waiting");
      clock += 49 * HOUR;
      expect((await linkPage(link.id)).state).toBe("expired");
      expect(await errorCode(await checkout(link.id))).toBe("not_payable");
      expect(packsOf("asha@example.com")).toEqual([]);
    });

    it("Siddhesh can cancel a link not paid; a payment already on its way still gives the credits", async () => {
      const link = await linked();
      expect((await post(`/admin/credits/links/${link.id}/cancel`, {}, "team-token")).status).toBe(403);
      const orderId = orderOf(link.id).provider_order_id as string;
      expect((await post(`/admin/credits/links/${link.id}/cancel`, {}, "owner-token")).status).toBe(200);
      expect((await linkPage(link.id)).state).toBe("cancelled");
      expect(await errorCode(await checkout(link.id))).toBe("not_payable");
      expect(await errorCode(await post(`/admin/credits/links/${link.id}/cancel`, {}, "owner-token"))).toBe("not_cancellable");
      // The client was already paying when he cancelled: the money counts.
      const signature = await hmacHex("razorpay-secret", `${orderId}|pay_CRED0004`);
      expect(await (await post("/plans/verify", { orderId: link.id, result: { razorpay_order_id: orderId, razorpay_payment_id: "pay_CRED0004", razorpay_signature: signature } })).json()).toMatchObject({ state: "paid" });
      expect(packsOf("asha@example.com")).toHaveLength(1);
    });

    it("only owners, with online booking, a gateway, an amount and a time to pay by 1 hour to 7 days away, before the last day", async () => {
      expect(await errorCode(await sendLink({}, "team-token"))).toBe("owner_only");
      expect((await sendLink({ payment: { kind: "link", amountPaise: 50, payBy: new Date(clock + 48 * HOUR).toISOString() } })).status).toBe(400);
      expect(await errorCode(await sendLink({ payment: { kind: "link", amountPaise: 499_900, payBy: new Date(clock + HOUR / 2).toISOString() } }))).toBe("bad_deadline");
      expect(await errorCode(await sendLink({ payment: { kind: "link", amountPaise: 499_900, payBy: new Date(clock + 8 * 24 * HOUR).toISOString() } }))).toBe("bad_deadline");
      expect(await errorCode(await sendLink({ lastDate: "2026-11-02" }))).toBe("bad_deadline");
      world.settings.razorpayDown = true;
      expect(await errorCode(await sendLink())).toBe("payment_unavailable");
      world.settings.razorpayDown = false;
      expect(world.tables.plan_orders).toEqual([]);
      world.tables.site_content!.push({ key: "booking", draft: {}, published: { mode: "whatsapp" } });
      expect(await errorCode(await sendLink())).toBe("online_off");
      // Complimentary credits are still given the same way.
      expect((await sendLink({ payment: { kind: "free" } })).status).toBe(200);
    });

    it("a link's page shows only links", async () => {
      expect((await app.request("/api/plans/link/not-an-id")).status).toBe(404);
      expect((await app.request("/api/plans/link/00000000-0000-4000-8000-000000000999")).status).toBe(404);
      const bought = (await (await buyPlan()).json()) as PlanOrderResponse;
      expect((await app.request(`/api/plans/link/${bought.orderId}`)).status).toBe(404);
      expect((await app.request(`/api/plans/link/${bought.orderId}/checkout`)).status).toBe(404);
    });
  });

  it("Siddhesh books a session with a client's credit from the dashboard", async () => {
    const id = await subscribed({ notify: false });
    const response = await post(
      "/admin/bookings",
      {
        service: "career-consultation",
        startsAt: TUESDAY_10,
        locale: "en",
        contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
        details: {},
        payment: { kind: "subscription" },
        notify: false,
      } satisfies CreateOwnerBookingRequest,
      "owner-token",
    );
    expect(response.status).toBe(200);
    const { booking } = (await response.json()) as CreateOwnerBookingResponse;
    expect(bookingRow(booking.id)).toMatchObject({ status: "confirmed", paid_by: "subscription", subscription_id: id, subscription_line: "career", amount_paise: 0 });
    expect(booking.plan).toBe("Gold plan");
  });
});
