import { beforeEach, describe, expect, it } from "vitest";
import type { CreateOrderRequest, CreateOrderResponse, GiveCreditsRequest, GiveCreditsResponse, SweepResponse } from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { hmacHex } from "./crypto.ts";
import { readEnv } from "./env.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

/**
 * Insights' backend side (docs/dashboard/SKILL.md → Insights): every failed
 * try to pay is noted once with the gateway's code and a plain category; the
 * browser reports a closed window; the sweep follows up once, an hour later,
 * while it can still be paid; and the website's visitor counter keeps a hash,
 * never the address.
 */

const env = readEnv(
  {
    SUPABASE_URL: SUPABASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
    RAZORPAY_KEY_ID: "rzp_test_key",
    RAZORPAY_KEY_SECRET: "razorpay-secret",
    PAYMENT_PROVIDER: "razorpay",
    RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
    CRON_SECRET: "cron-secret",
    RESEND_API_KEY: "re_test",
    SITE_URL: "https://vidhilikhit.example",
    ALLOWED_ORIGINS: "https://vidhilikhit.example,http://localhost:3000",
  },
  "node",
);

const HOUR = 3_600_000;
/** Tuesday 10:00 IST: an open time. */
const TUESDAY_10 = "2026-11-03T04:30:00.000Z";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";

let clock: number;
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  clock = Date.parse("2026-11-02T08:00:00+05:30");
  world = createWorld(() => clock);
  app = createApp(env, world.fetcher, () => clock);
});

const order = (overrides: Partial<CreateOrderRequest> = {}): CreateOrderRequest => ({
  service: "career-consultation",
  startsAt: TUESDAY_10,
  locale: "en",
  contact: { name: "Asha Patil", email: "Asha@Example.com", phone: "+919876543210" },
  details: { birth: { name: "Asha Patil", date: "1994-08-15", time: "06:45", place: { name: "Pusad", latitude: 19.91, longitude: 77.57, timeZone: "Asia/Kolkata" } } },
  ...overrides,
});
const post = (path: string, body: unknown, token?: string, headers: Record<string, string> = {}) =>
  app.request(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const ordered = async (overrides: Partial<CreateOrderRequest> = {}) => (await (await post("/bookings/order", order(overrides))).json()) as CreateOrderResponse;
const webhook = async (body: object) => {
  const event = JSON.stringify(body);
  await post("/webhooks/razorpay", event, undefined, { "X-Razorpay-Signature": await hmacHex("webhook-secret", event) });
};
const failedEvent = (orderId: string, id: string, extra: Record<string, string> = {}) => ({
  event: "payment.failed",
  payload: { payment: { entity: { id, order_id: orderId, method: "upi", error_description: "Payment failed because of incorrect PIN", error_code: "BAD_REQUEST_ERROR", error_reason: "incorrect_pin", error_source: "customer", ...extra } } },
});
const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
const failures = () => world.tables.payment_failures!;
const report = (body: object) => app.request("/api/payments/problem", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) });

describe("payment problems", () => {
  it("notes every failed try once, with the gateway's code, whom it blames and a plain category", async () => {
    const created = await ordered();
    const orderId = created.checkout.orderId;
    await webhook(failedEvent(orderId, "pay_TESTFAIL1"));
    await webhook(failedEvent(orderId, "pay_TESTFAIL1")); // sent twice
    // The payment check lists both tries: the second is noted, the first not again.
    world.settings.orderPayments[orderId] = [
      { id: "pay_TESTFAIL1", status: "failed", error_description: "Payment failed because of incorrect PIN", error_reason: "incorrect_pin", method: "upi", created_at: 1 },
      { id: "pay_TESTFAIL2", status: "failed", error_description: "Insufficient balance", error_reason: "insufficient_funds", error_source: "customer", method: "upi", created_at: 2 },
    ];
    await app.request(`/api/bookings/${created.bookingId}/payment`);
    expect(failures().map((row) => [row.attempt, row.kind, row.category, row.code, row.source, row.method])).toEqual([
      ["pay_TESTFAIL1", "error", "wrong_pin", "incorrect_pin", "customer", "upi"],
      ["pay_TESTFAIL2", "error", "balance", "insufficient_funds", "customer", "upi"],
    ]);
    expect(failures()[0]).toMatchObject({ booking_id: created.bookingId, email: "asha@example.com", provider: "razorpay", amount_paise: created.amountPaise });

    // A try that fails after one went through doesn't count.
    await webhook({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTGOOD1", order_id: orderId, method: "upi" } } } });
    await webhook(failedEvent(orderId, "pay_TESTFAIL3"));
    expect(failures()).toHaveLength(2);
  });

  it("notes a payment window that never opened (the gateway refused the order)", async () => {
    world.settings.razorpayDown = true;
    const response = await post("/bookings/order", order());
    expect(response.status).toBe(502);
    expect(failures()).toEqual([expect.objectContaining({ kind: "not_opened", category: "not_opened", provider: "razorpay", email: "asha@example.com" })]);
  });

  it("takes the browser's word for a closed window on an unpaid booking, once per try", async () => {
    const created = await ordered();
    expect((await report({ bookingId: created.bookingId, kind: "dropped", attempt: "try-0001-abcd" })).status).toBe(200);
    expect((await report({ bookingId: created.bookingId, kind: "dropped", attempt: "try-0001-abcd" })).status).toBe(200);
    expect(failures()).toEqual([expect.objectContaining({ kind: "dropped", category: "closed", attempt: "web-try-0001-abcd", booking_id: created.bookingId })]);
    expect((await report({ bookingId: created.bookingId, kind: "error", attempt: "try-0002-abcd" })).status).toBe(400);
    expect((await report({ kind: "dropped", attempt: "try-0003-abcd" })).status).toBe(400);
    expect((await report({ bookingId: created.bookingId, kind: "dropped", attempt: "x" })).status).toBe(400);

    // Paid: a late report is ignored.
    await webhook({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_TESTGOOD1", order_id: created.checkout.orderId, method: "upi" } } } });
    await report({ bookingId: created.bookingId, kind: "dropped", attempt: "try-0004-abcd" });
    expect(failures()).toHaveLength(1);
  });
});

describe("following up a payment that didn't go through", () => {
  it("an hour after the last try, emails the client (try again, WhatsApp) and the owners, once", async () => {
    const created = await ordered();
    await webhook(failedEvent(created.checkout.orderId, "pay_TESTFAIL1"));
    clock += 30 * 60_000;
    expect((await sweep()).paymentFollowups).toBe(0);
    clock += 31 * 60_000;
    expect((await sweep()).paymentFollowups).toBe(1);
    const client = world.emails.find((email) => email.to === "asha@example.com")!;
    expect(client.subject).toBe("Your payment didn't go through");
    expect(client.html).toContain("https://vidhilikhit.example/en/book/career-consultation/");
    expect(client.text).toContain("is still free");
    const owner = world.emails.find((email) => email.to === "owner@example.com")!;
    expect(owner.subject).toBe("Asha Patil couldn't pay for Career Consultation");
    expect(owner.text).toContain("Last problem: Wrong PIN or OTP · Payment failed because of incorrect PIN");
    expect(owner.html).toContain("/dashboard/insights/?tab=payments");
    expect(world.tables.payment_followups).toEqual([expect.objectContaining({ booking_id: created.bookingId, outcome: "emailed" })]);

    clock += HOUR;
    expect((await sweep()).paymentFollowups).toBe(0);
    expect(world.emails).toHaveLength(2);
  });

  it("stays quiet when they booked since, or the time was taken", async () => {
    const first = await ordered();
    await report({ bookingId: first.bookingId, kind: "dropped", attempt: "try-0001-abcd" });
    // A few minutes later they came back and paid for another time.
    clock += 5 * 60_000;
    const again = await ordered({ startsAt: "2026-11-03T05:30:00.000Z" });
    const signature = await hmacHex("razorpay-secret", `${again.checkout.orderId}|pay_TESTGOOD9`);
    await post("/bookings/verify", { bookingId: again.bookingId, result: { razorpay_order_id: again.checkout.orderId, razorpay_payment_id: "pay_TESTGOOD9", razorpay_signature: signature } });
    const before = world.emails.length;
    clock += 2 * HOUR;
    expect((await sweep()).paymentFollowups).toBe(0);
    expect(world.emails).toHaveLength(before);
    expect(world.tables.payment_followups).toEqual([expect.objectContaining({ booking_id: first.bookingId, outcome: "skipped" })]);
  });

  it("points a payment link for credits back to its page while it can still be paid", async () => {
    const gift: GiveCreditsRequest = {
      email: "meera@example.com",
      name: "Meera Joshi",
      lines: [{ id: "l1", services: ["career-consultation"], credits: 2 }],
      startDate: "2026-11-02",
      lastDate: "2027-01-31",
      payment: { kind: "link", amountPaise: 499_900, payBy: new Date(clock + 48 * HOUR).toISOString() },
      notify: false,
    };
    const { link } = (await (await post("/admin/credits", gift, "owner-token")).json()) as GiveCreditsResponse;
    const row = world.tables.plan_orders!.find((item) => item.id === link!.id)!;
    await webhook(failedEvent(String(row.provider_order_id), "pay_CREDFAIL1", { error_reason: "payment_timed_out", error_description: "The UPI request expired" }));
    expect(failures()).toEqual([expect.objectContaining({ plan_order_id: link!.id, category: "timed_out", email: "meera@example.com" })]);
    expect(row.status).toBe("failed");
    clock += 2 * HOUR;
    expect((await sweep()).paymentFollowups).toBe(1);
    const client = world.emails.find((email) => email.to === "meera@example.com")!;
    expect(client.html).toContain(link!.url.replace(/&/g, "&amp;"));
    expect(client.text).toContain("you can pay until");
  });
});

describe("the visitor counter", () => {
  const visit = (body: object, headers: Record<string, string> = {}) =>
    app.request("/api/visit", { method: "POST", headers: { "Content-Type": "text/plain", "User-Agent": IPHONE, "X-Forwarded-For": "203.0.113.7, 10.0.0.1", ...headers }, body: JSON.stringify(body) });
  const visits = () => world.tables.site_visits!;

  it("counts a hash of the address and browser with today's secret, never the address", async () => {
    expect((await visit({ path: "/en/book/career-consultation/?utm_source=x", source: "Instagram" })).status).toBe(204);
    expect(visits()).toEqual([
      expect.objectContaining({ p_day: "2026-11-02", p_view: true, p_steps: 3, p_path: "/en/book/career-consultation/", p_source: "instagram", p_device: "mobile", p_lang: "en" }),
    ]);
    const hash = String(visits()[0]!.p_visitor);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(visits())).not.toContain("203.0.113.7");

    await visit({ path: "/hi/", source: "direct" });
    expect(visits()[1]!.p_visitor).toBe(hash); // same person, same day
    await visit({ path: "/hi/" }, { "X-Forwarded-For": "198.51.100.1" });
    expect(visits()[2]!.p_visitor).not.toBe(hash);
  });

  it("skips robots, other paths and nonsense, and always answers 204", async () => {
    expect((await visit({ path: "/en/" }, { "User-Agent": "Googlebot/2.1" })).status).toBe(204);
    expect((await visit({ path: "/dashboard/" })).status).toBe(204);
    expect((await app.request("/api/visit", { method: "POST", headers: { "User-Agent": IPHONE, "X-Forwarded-For": "203.0.113.7" }, body: "not json" })).status).toBe(204);
    expect(visits()).toHaveLength(0);
  });
});

describe("where a booking came from", () => {
  it("keeps the source word the website sends, cleaned", async () => {
    const created = await ordered({ source: "Instagram Story!" });
    expect(world.tables.bookings!.find((row) => row.id === created.bookingId)?.source).toBe("instagram-story");
    const plain = await ordered({ startsAt: "2026-11-03T05:30:00.000Z", contact: { name: "Ravi", email: "ravi@example.com", phone: "+919800000000" } });
    expect(world.tables.bookings!.find((row) => row.id === plain.bookingId)?.source).toBeNull();
  });
});
