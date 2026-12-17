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
 * while it can still be paid; and the website's journey steps (`/e`) are
 * kept with the visit, never an address.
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
    // The owners open Insights → Payments with this problem highlighted.
    expect(owner.html).toContain(`/dashboard/insights/?tab=payments&amp;period=90d&amp;problem=${created.bookingId}`);
    expect(owner.html).toContain("Open in the dashboard");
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

  it("offers other times when the one they chose isn't open any more", async () => {
    const created = await ordered();
    await webhook(failedEvent(created.checkout.orderId, "pay_TESTFAIL1"));
    // 21 hours on, 10:00 tomorrow is within the booking notice: that time can't be booked again.
    clock += 21 * HOUR;
    expect((await sweep()).paymentFollowups).toBe(1);
    const client = world.emails.find((email) => email.to === "asha@example.com")!;
    expect(client.text).toContain("isn't open any more, but other times are");
    expect(client.html).toContain("https://vidhilikhit.example/en/book/career-consultation/");
  });

  it("sends a reminder from the dashboard (owners and the team), kept with who and when; none once they've paid", async () => {
    world.tables.profiles!.push({ id: "user-team", email: "helper@example.com" });
    world.tables.admin_emails!.push({ email: "helper@example.com", name: "Helper", is_owner: false, notify: null });
    const created = await ordered();
    await webhook(failedEvent(created.checkout.orderId, "pay_TESTFAIL1"));
    clock += 10 * 60_000;

    const sent = await post("/admin/payments/remind", { bookingId: created.bookingId }, "team-token");
    expect(sent.status).toBe(200);
    expect(await sent.json()).toEqual({ ok: true, at: new Date(clock).toISOString() });
    expect(world.emails.filter((email) => email.to === "asha@example.com").map((email) => email.subject)).toEqual(["Your payment didn't go through"]);
    expect(world.tables.payment_reminders).toEqual([expect.objectContaining({ booking_id: created.bookingId, plan_order_id: null, kind: "email", by_user: "user-team", by_name: "Helper" })]);

    expect((await post("/admin/payments/remind", { bookingId: created.bookingId }, "client-token")).status).toBe(403);
    expect((await post("/admin/payments/remind", { bookingId: created.bookingId, orderId: created.bookingId }, "owner-token")).status).toBe(400);
    expect((await post("/admin/payments/remind", { bookingId: "00000000-0000-4000-8000-000000000000" }, "owner-token")).status).toBe(404);

    // Paid since: nothing to remind them of.
    const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|pay_TESTGOOD1`);
    await post("/bookings/verify", { bookingId: created.bookingId, result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTGOOD1", razorpay_signature: signature } });
    const late = await post("/admin/payments/remind", { bookingId: created.bookingId }, "owner-token");
    expect(late.status).toBe(409);
    expect(((await late.json()) as { error: { code: string } }).error.code).toBe("nothing_to_pay");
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
    // The owners open Insights → Payments at this payment link (there's no booking yet).
    const owner = world.emails.find((email) => email.to === "owner@example.com")!;
    expect(owner.html).toContain(`problem=${link!.id}`);
  });
});

describe("the journey's steps (/e)", () => {
  const VISITOR = "7a3c9e10-1b2c-4d5e-8f90-123456789abc";
  const VISIT = "0f1e2d3c-4b5a-4968-8776-5a4b3c2d1e0f";
  const beacon = (body: object, headers: Record<string, string> = {}) =>
    app.request("/api/e", { method: "POST", headers: { "Content-Type": "text/plain", "User-Agent": IPHONE, ...headers }, body: JSON.stringify(body) });
  const visits = () => world.tables.site_visits!;

  it("keeps the visit and its steps with the ref, device, language and the Worker's city, never an address", async () => {
    const geo = encodeURIComponent(JSON.stringify({ city: "Pune", region: "Maharashtra", country: "in" }));
    const sent = await beacon(
      {
        v: VISITOR,
        s: VISIT,
        n: 1,
        a: 90_000,
        src: "Instagram",
        cmp: "Diwali 2026",
        land: "/hi/services/",
        e: [
          [0, "view", "/hi/services/"],
          [40_000, "view", "/hi/book/career-consultation/"],
          [80_000, "time", "career-consultation"],
        ],
      },
      { "X-VL-Geo": geo, "X-Forwarded-For": "203.0.113.7" },
    );
    expect(sent.status).toBe(204);
    expect(visits()).toEqual([
      expect.objectContaining({
        p_visit: VISIT,
        p_visitor: VISITOR,
        p_ref: "VL-F8Y9W4",
        p_started: new Date(clock - 90_000).toISOString(),
        p_new: true,
        p_source: "instagram",
        p_campaign: "diwali-2026",
        p_landing: "/hi/services/",
        p_lang: "hi",
        p_device: "mobile",
        p_city: "Pune",
        p_country: "IN",
        p_views: 2,
        p_steps: 1 | 4 | 8,
        p_events: [
          [0, "view", "/hi/services/"],
          [40, "view", "/hi/book/career-consultation/"],
          [80, "time", "career-consultation"],
        ],
      }),
    ]);
    expect(JSON.stringify(visits())).not.toContain("203.0.113.7");
  });

  it("keeps the link's medium, content and saved link, cleaned; pages from before them send none", async () => {
    await beacon({ v: VISITOR, s: VISIT, a: 10, src: "IG", med: "Social", cnt: "Story 2", lnk: "K7M2QD", land: "/en/", e: [[0, "view", "/en/"]] });
    expect(visits()[0]).toMatchObject({ p_source: "instagram", p_medium: "social", p_content: "story-2", p_link: "k7m2qd" });
    await beacon({ v: VISITOR, s: VISIT, a: 20, src: "google", land: "/en/", e: [[0, "view", "/en/"]] });
    expect(visits()[1]).toMatchObject({ p_source: "google", p_medium: null, p_content: null, p_link: null });
  });

  it("skips robots, other pages and nonsense, and always answers 204", async () => {
    const body = { v: VISITOR, s: VISIT, a: 10, src: "direct", land: "/en/", e: [[0, "view", "/en/"]] };
    expect((await beacon(body, { "User-Agent": "Googlebot/2.1" })).status).toBe(204);
    expect((await beacon({ ...body, land: "/dashboard/" })).status).toBe(204);
    expect((await beacon({ ...body, e: [] })).status).toBe(204);
    expect((await app.request("/api/e", { method: "POST", headers: { "User-Agent": IPHONE }, body: "not json" })).status).toBe(204);
    expect(visits()).toHaveLength(0);
  });

  it("keeps a free tool's result and PDF with the tool, and drops ones naming no tool", async () => {
    await beacon({
      v: VISITOR,
      s: VISIT,
      a: 120_000,
      src: "direct",
      land: "/en/kundli/",
      e: [
        [0, "view", "/en/kundli/"],
        [30_000, "tool_used", "kundli"],
        [60_000, "pdf", "kundli"],
        [70_000, "pdf", "asha-1994"],
        [80_000, "tool_used"],
      ],
    });
    expect(visits()[0]).toMatchObject({
      p_steps: 2048 | 131072 | 262144,
      p_events: [
        [0, "view", "/en/kundli/"],
        [30, "tool_used", "kundli"],
        [60, "pdf", "kundli"],
      ],
    });
  });

  it("takes a leave beacon as only when the visit's last page ended", async () => {
    await beacon({ v: VISITOR, s: VISIT, a: 300_000, src: "direct", land: "/en/", e: [], l: 1 });
    expect(visits()).toHaveLength(0);
    expect(world.tables.visits_left).toEqual([{ p_visit: VISIT, p_visitor: VISITOR }]);
    // A leave mark with events is an ordinary beacon.
    await beacon({ v: VISITOR, s: VISIT, a: 310_000, src: "direct", land: "/en/", e: [[305_000, "view", "/en/services/"]], l: 1 });
    expect(visits()).toHaveLength(1);
    expect(world.tables.visits_left).toHaveLength(1);
  });

  it("takes a ping as only seen now (Live now), never as a page or a leave", async () => {
    await beacon({ v: VISITOR, s: VISIT, a: 400_000, src: "direct", land: "/en/", e: [], p: 1 });
    expect(visits()).toHaveLength(0);
    expect(world.tables.visits_left ?? []).toHaveLength(0);
    expect(world.tables.visits_seen).toEqual([{ p_visit: VISIT, p_visitor: VISITOR }]);
    // A ping mark with events is an ordinary beacon; with a leave mark, a leave.
    await beacon({ v: VISITOR, s: VISIT, a: 410_000, src: "direct", land: "/en/", e: [[405_000, "view", "/en/services/"]], p: 1 });
    await beacon({ v: VISITOR, s: VISIT, a: 420_000, src: "direct", land: "/en/", e: [], p: 1, l: 1 });
    expect(visits()).toHaveLength(1);
    expect(world.tables.visits_left).toHaveLength(1);
    expect(world.tables.visits_seen).toHaveLength(1);
  });
});

describe("where a booking came from", () => {
  it("keeps the website visit a booking was made in", async () => {
    const visitor = "7a3c9e10-1b2c-4d5e-8f90-123456789abc";
    const visit = "0f1e2d3c-4b5a-4968-8776-5a4b3c2d1e0f";
    const created = await ordered({ source: "instagram", visitor, visit });
    expect(world.tables.bookings!.find((row) => row.id === created.bookingId)).toMatchObject({ source: "instagram", visitor_id: visitor, visit_id: visit });
    // One without the other is ignored.
    const half = await ordered({ startsAt: "2026-11-03T05:30:00.000Z", contact: { name: "Ravi", email: "ravi@example.com", phone: "+919800000000" }, visitor });
    expect(world.tables.bookings!.find((row) => row.id === half.bookingId)?.visitor_id).toBeUndefined();
    expect((await post("/bookings/order", order({ startsAt: "2026-11-03T06:30:00.000Z", visitor: "nope", visit }))).status).toBe(400);
  });

  it("links a booking the team makes to the website visits behind the WhatsApp ref they pasted", async () => {
    world.tables.site_visits!.push({ p_visit: "visit-1", p_visitor: "visitor-1", p_ref: "VL-F8Y9W4", p_source: "instagram" });
    const made = (overrides: object) =>
      post(
        "/admin/bookings",
        {
          service: "career-consultation",
          startsAt: TUESDAY_10,
          locale: "en",
          contact: { name: "Meera", email: "meera@example.com", phone: "" },
          details: {},
          payment: { kind: "free" },
          notify: false,
          ...overrides,
        },
        "owner-token",
      );
    const linked = (await (await made({ websiteRef: "Hello Siddhesh…\n\nWebsite code: vl-f8y9w4" })).json()) as { websiteRef?: string; booking: { id: string } };
    expect(linked.websiteRef).toBe("linked");
    expect(world.tables.bookings!.find((row) => row.id === linked.booking.id)).toMatchObject({ visitor_id: "visitor-1", visit_id: "visit-1" });
    // A code sent before codes had 6 characters: its first 4 still find them.
    const older = (await (await made({ websiteRef: "Hello Siddhesh…\n\nRef vl-f8y9", startsAt: "2026-11-03T10:30:00.000Z" })).json()) as { websiteRef?: string; booking: { id: string } };
    expect(older.websiteRef).toBe("linked");

    const unknown = (await (await made({ websiteRef: "VL-ZZZZ", startsAt: "2026-11-03T06:30:00.000Z" })).json()) as { websiteRef?: string; booking: { id: string } };
    expect(unknown.websiteRef).toBe("not_found");
    expect(world.tables.bookings!.find((row) => row.id === unknown.booking.id)?.visitor_id).toBeUndefined();
    const none = (await (await made({ startsAt: "2026-11-03T08:30:00.000Z" })).json()) as { websiteRef?: string };
    expect(none.websiteRef).toBeUndefined();
  });

  it("keeps the source word the website sends, cleaned", async () => {
    const created = await ordered({ source: "Instagram Story!" });
    expect(world.tables.bookings!.find((row) => row.id === created.bookingId)?.source).toBe("instagram-story");
    const plain = await ordered({ startsAt: "2026-11-03T05:30:00.000Z", contact: { name: "Ravi", email: "ravi@example.com", phone: "+919800000000" } });
    expect(world.tables.bookings!.find((row) => row.id === plain.bookingId)?.source).toBeNull();
  });
});
