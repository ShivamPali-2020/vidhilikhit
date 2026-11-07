import { beforeEach, describe, expect, it } from "vitest";
import type {
  AvailabilityResponse,
  BookingCheckoutResponse,
  BookingResponse,
  CancelBookingResponse,
  CreateOrderRequest,
  CreateOrderResponse,
  CreateOwnerBookingRequest,
  CreateOwnerBookingResponse,
  GoogleConnectResponse,
  OwnerActionResponse,
  OwnerTimesResponse,
  PaymentCheckResponse,
  RefundRequest,
  ShareNotesResponse,
  SweepResponse,
} from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { encryptText, hmacHex } from "./crypto.ts";
import { readEnv } from "./env.ts";
import { signState } from "./google.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

const TOKEN_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
const env = readEnv(
  {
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
  },
  "node",
);

/** Monday 2 November 2026, 8 am IST. */
let clock = Date.parse("2026-11-02T08:00:00+05:30");
const HOUR = 3_600_000;
/** Tuesday 10:00 IST: an open time. */
const TUESDAY_10 = "2026-11-03T04:30:00.000Z";

let world: ReturnType<typeof createWorld>;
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

  it("lets the owner move a session past the booking window, but not into time off", async () => {
    save({ hours: [[], [["10:00", "13:00"]], [["10:00", "13:00"]], [], [], [], []] });
    world.tables.time_off!.push({ id: "off-2", starts_at: "2026-11-09T18:30:00Z", ends_at: "2026-11-10T18:30:00Z", all_day: true, note: "" });
    const id = await bookAndPay();
    const owner = ((await (await app.request(`/api/admin/bookings/${id}/times`, { headers: { Authorization: "Bearer owner-token" } })).json()) as OwnerTimesResponse).days;
    expect(owner).toHaveLength(61);
    expect(owner.find((day) => day.date === "2026-11-10")!.slots).toEqual([]); // away all day
    expect(owner.find((day) => day.date === "2026-12-01")!.slots).toContain("2026-12-01T04:30:00.000Z");
    const move = await post(`/admin/bookings/${id}/confirm`, { startsAt: "2026-11-10T04:30:00.000Z" }, "owner-token");
    expect(await errorCode(move)).toBe("time_unavailable");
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
    const event = world.google.find((call) => call.url.includes("/events?"))!;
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

  it("takes a pasted Meet link (and nothing else) without touching the calendar", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect(await errorCode(await post(`/admin/bookings/${id}/meet`, { url: "https://zoom.us/j/123" }, "owner-token"))).toBe("bad_meet_link");
    const body = (await (await post(`/admin/bookings/${id}/meet`, { url: "meet.google.com/XYZ-ABCD-EFG?authuser=0" }, "owner-token")).json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "pasted", booking: { meetUrl: "https://meet.google.com/xyz-abcd-efg" } });
    expect(world.google.some((call) => call.url.includes("/events"))).toBe(false);
    expect(world.emails.at(-1)?.html).toContain("https://meet.google.com/xyz-abcd-efg");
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
    const offGrid = await post(`/admin/bookings/${second}/confirm`, { startsAt: "2026-11-03T06:40:00.000Z" }, "owner-token");
    expect(await errorCode(offGrid)).toBe("time_unavailable");
    expect(world.razorpay.filter((call) => call.path.endsWith("/capture"))).toHaveLength(1);

    const noon = "2026-11-03T06:30:00.000Z";
    const body = (await (await post(`/admin/bookings/${second}/confirm`, { startsAt: noon }, "owner-token")).json()) as OwnerActionResponse;
    expect(body.booking).toMatchObject({ status: "confirmed", startsAt: noon, endsAt: "2026-11-03T06:55:00.000Z" });
    expect(world.google.filter((call) => call.url.includes("/events?")).at(-1)?.body).toMatchObject({ start: { dateTime: noon } });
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
    // Google reports both sessions as busy, plus 5–6 pm.
    world.settings.calendarBusy = [
      { start: "2026-11-03T04:30:00Z", end: "2026-11-03T04:55:00Z" },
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
    expect(((await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse).form).toBeUndefined();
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
