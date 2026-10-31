import { beforeEach, describe, expect, it } from "vitest";
import type {
  AvailabilityResponse,
  BookingResponse,
  CancelBookingResponse,
  CreateOrderRequest,
  CreateOrderResponse,
  GoogleConnectResponse,
  OwnerActionResponse,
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

/** Books Tuesday 10:00 and pays (Checkout's handler), returning the booking id. */
const bookAndPay = async (token?: string) => {
  const created = (await (await post("/bookings/order", order(), token)).json()) as CreateOrderResponse;
  const signature = await hmacHex("razorpay-secret", `${created.orderId}|pay_TESTPAY01`);
  await post("/bookings/verify", { bookingId: created.bookingId, orderId: created.orderId, paymentId: "pay_TESTPAY01", signature });
  return created.bookingId;
};

const bookingRow = (id: string) => world.tables.bookings!.find((row) => row.id === id)!;
const paymentRow = (id: string) => world.tables.payments!.find((row) => row.booking_id === id)!;

describe("availability", () => {
  it("offers open times minus taken bookings and Google Calendar busy time", async () => {
    world.tables.google_connection!.push({ id: true, email: "calendar@example.com", refresh_token: await encryptText(TOKEN_KEY, "refresh"), connected_at: "x" });
    world.settings.calendarBusy = [{ start: "2026-11-03T05:30:00Z", end: "2026-11-03T06:30:00Z" }]; // 11:00–12:00 IST
    await post("/bookings/order", order());
    const response = await app.request("/api/bookings/availability?service=career-consultation");
    const body = (await response.json()) as AvailabilityResponse;
    expect(body.days).toHaveLength(31);
    const tuesday = body.days.find((day) => day.date === "2026-11-03")!.slots;
    expect(tuesday).not.toContain(TUESDAY_10); // just held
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

describe("POST /bookings/order", () => {
  it("holds the time and makes a manual-capture order for the price in the config", async () => {
    const response = await post("/bookings/order", { ...order(), amountPaise: 100 });
    expect(response.status).toBe(200);
    const body = (await response.json()) as CreateOrderResponse;
    expect(body).toMatchObject({ amountPaise: 329_900, currency: "INR", keyId: "rzp_test_key" });
    const booking = bookingRow(body.bookingId);
    expect(booking).toMatchObject({ status: "held", contact_email: "asha@example.com", user_id: null, amount_paise: 329_900, gap_minutes: 10 });
    expect(world.razorpay[0]?.body).toMatchObject({
      amount: 329_900,
      receipt: booking.reference,
      payment: { capture: "manual", capture_options: { manual_expiry_period: 1440, refund_speed: "normal" } },
    });
    expect(paymentRow(body.bookingId)).toMatchObject({ razorpay_order_id: body.orderId, status: "created" });
  });

  it("puts a signed-in visitor's booking in their account", async () => {
    const body = (await (await post("/bookings/order", order(), "client-token")).json()) as CreateOrderResponse;
    expect(bookingRow(body.bookingId).user_id).toBe("user-client");
  });

  it("refuses a time that isn't offered, or was just taken", async () => {
    expect((await post("/bookings/order", order({ startsAt: "2026-11-03T04:45:00.000Z" }))).status).toBe(409);
    await post("/bookings/order", order());
    const second = await post("/bookings/order", order({ contact: { name: "Ravi", email: "ravi@example.com", phone: "+919800000000" } }));
    expect(second.status).toBe(409);
    expect(((await second.json()) as { error: { code: string } }).error.code).toBe("slot_taken");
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
    const response = await post("/bookings/verify", { bookingId: created.bookingId, orderId: created.orderId, paymentId: "pay_TESTPAY01", signature: "0".repeat(64) });
    expect(response.status).toBe(400);
    expect(bookingRow(created.bookingId).status).toBe("held");
  });

  it("waits for Siddhesh once paid, and emails the client and the owner once", async () => {
    const id = await bookAndPay();
    // 24 hours after paying, less 30 minutes (earlier than 2 hours before the session).
    expect(bookingRow(id)).toMatchObject({ status: "awaiting_approval", confirm_by: "2026-11-03T02:00:00.000Z" });
    expect(paymentRow(id)).toMatchObject({ status: "authorized", razorpay_payment_id: "pay_TESTPAY01" });
    expect(world.emails.map((email) => email.to)).toEqual(["asha@example.com", "owner@example.com"]);
    expect(world.emails[1]?.html).toContain("+919876543210");

    // The webhook arrives afterwards: nothing changes, no second email.
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTPAY01", order_id: paymentRow(id).razorpay_order_id, method: "upi" } } } });
    const response = await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(response.status).toBe(200);
    expect(world.emails).toHaveLength(2);
  });

  it("records a payment from the webhook alone (the client closed the tab)", async () => {
    const created = (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
    const event = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTPAY02", order_id: created.orderId, method: "card" } } } });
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

  it("confirms without a Meet link while Google isn't connected", async () => {
    const id = await bookAndPay();
    const body = (await (await post(`/admin/bookings/${id}/confirm`, {}, "owner-token")).json()) as OwnerActionResponse;
    expect(body).toMatchObject({ calendar: "not_connected", booking: { status: "confirmed", meetUrl: null } });
  });

  it("declining before confirming releases the hold (no charge, no refund)", async () => {
    const id = await bookAndPay();
    const before = world.razorpay.length;
    const body = (await (await post(`/admin/bookings/${id}/decline`, { note: "I'm travelling that day." }, "owner-token")).json()) as OwnerActionResponse;
    expect(body.booking.status).toBe("declined");
    expect(world.razorpay).toHaveLength(before);
    expect(world.emails.at(-1)?.html).toContain("I&#39;m travelling that day.");
  });

  it("can't confirm twice", async () => {
    const id = await bookAndPay();
    await post(`/admin/bookings/${id}/confirm`, {}, "owner-token");
    expect((await post(`/admin/bookings/${id}/confirm`, {}, "owner-token")).status).toBe(409);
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

  it("later than that: half back, settled when Razorpay's webhook says so", async () => {
    const id = await confirmed();
    clock = Date.parse(TUESDAY_10) - 5 * HOUR;
    world.settings.refundStatus = "pending";
    const body = (await (await post(`/bookings/${id}/cancel`, {}, "client-token")).json()) as CancelBookingResponse;
    expect(body.terms).toEqual({ kind: "refund", percent: 50, amountPaise: 164_950 });
    expect(body.booking.status).toBe("refund_pending");

    const refund = world.tables.refunds![0]!;
    const event = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: refund.razorpay_refund_id, payment_id: "pay_TESTPAY01", amount: 164_950, status: "processed" } } } });
    await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
    expect(bookingRow(id).status).toBe("refunded");
    expect(paymentRow(id)).toMatchObject({ status: "captured", refunded_paise: 164_950 });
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

describe("connecting Google Calendar", () => {
  it("sends the owner to Google and saves the connection, encrypted, when they come back", async () => {
    const start = (await (await post("/admin/google/connect", { returnTo: "http://localhost:3000/en/account/" }, "owner-token")).json()) as GoogleConnectResponse;
    const consent = new URL(start.url);
    expect(consent.origin).toBe("https://accounts.google.com");
    expect(consent.searchParams.get("redirect_uri")).toBe(`${SUPABASE}/functions/v1/api/google/callback`);
    expect(consent.searchParams.get("scope")).toContain("calendar.freebusy");

    const back = await app.request(`/api/google/callback?code=abc&state=${encodeURIComponent(consent.searchParams.get("state") ?? "")}`);
    expect(back.status).toBe(302);
    expect(back.headers.get("Location")).toBe("http://localhost:3000/en/account/?google=connected");
    const saved = world.tables.google_connection![0]!;
    expect(saved.email).toBe("calendar@example.com");
    expect(saved.refresh_token).not.toContain("google-refresh");
  });

  it("refuses to return anywhere but the website", async () => {
    expect((await post("/admin/google/connect", { returnTo: "https://evil.example/" }, "owner-token")).status).toBe(400);
  });

  it("ignores a callback whose state wasn't signed here or has expired", async () => {
    const stale = await signState(env, { userId: "user-owner", returnTo: "http://localhost:3000/en/account/", expires: Date.now() - 1 });
    const back = await app.request(`/api/google/callback?code=abc&state=${encodeURIComponent(stale)}`);
    expect(back.headers.get("Location")).toBe("https://vidhilikhit.example/en/account/?google=failed");
    expect(world.tables.google_connection).toHaveLength(0);
  });
});
