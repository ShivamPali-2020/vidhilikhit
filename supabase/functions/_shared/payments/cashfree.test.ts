import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type {
  BookingCheckoutResponse,
  BookingResponse,
  CreateOrderRequest,
  CreateOrderResponse,
  CreateOwnerBookingRequest,
  CreateOwnerBookingResponse,
  PaymentCheckResponse,
  PaymentGatewaysResponse,
  PaymentsHealthResponse,
} from "../../../../src/types/api.ts";
import { createApp } from "../app.ts";
import { hmacHex } from "../crypto.ts";
import { readEnv } from "../env.ts";
import { createWorld, SUPABASE } from "../test-fakes.ts";
import { cashfreePhone, CASHFREE_VERSION, rupees, webhookSignature } from "./cashfree.ts";

const keys = {
  SUPABASE_URL: SUPABASE,
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "razorpay-secret",
  RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
  CASHFREE_CLIENT_ID: "TEST_APP_ID",
  CASHFREE_CLIENT_SECRET: "cashfree-secret",
  CRON_SECRET: "cron-secret",
  RESEND_API_KEY: "re_test",
  SITE_URL: "https://vidhilikhit.example",
};
const env = readEnv({ ...keys, PAYMENT_PROVIDER: "cashfree" }, "node");

/** Monday 2 November 2026, 8 am IST. */
let clock = Date.parse("2026-11-02T08:00:00+05:30");
const MINUTE = 60_000;
/** Tuesday 10:00 IST: an open time. */
const TUESDAY_10 = "2026-11-03T04:30:00.000Z";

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
const get = async <T>(path: string) => (await (await app.request(`/api${path}`)).json()) as T;

const book = async () => (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
/** Cashfree says the order was paid (as its window or webhook would report). */
const paidAt = (orderId: string, id: string | number = 5114915011, group = "upi") => {
  world.settings.cashfreePayments[orderId] = [{ cf_payment_id: id, payment_status: "SUCCESS", payment_group: group, payment_time: "2026-11-02T08:01:00+05:30" }];
};
/** Books and pays through the payment window. */
const bookAndPay = async () => {
  const created = await book();
  paidAt(created.checkout.orderId);
  await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: created.checkout.orderId } });
  return created;
};
/** A webhook as Cashfree signs it: the timestamp then the raw body, with the client secret. */
const webhook = async (raw: string, secret = "cashfree-secret") => {
  const timestamp = String(clock);
  return post("/webhooks/cashfree", raw, undefined, { "x-webhook-timestamp": timestamp, "x-webhook-signature": await webhookSignature(secret, timestamp, raw), "x-webhook-version": CASHFREE_VERSION });
};

const bookingRow = (id: string) => world.tables.bookings!.find((row) => row.id === id)!;
const paymentRow = (id: string) => world.tables.payments!.find((row) => row.booking_id === id)!;
const history = (id: string) => world.tables.booking_events!.filter((row) => row.booking_id === id).map((row) => row.kind);

describe("Cashfree's own rules", () => {
  it("takes amounts in rupees with two decimals", () => {
    expect(rupees(329_900)).toBe(3299);
    expect(rupees(10_015)).toBe(100.15);
  });

  it("takes an Indian mobile as 10 digits and another country's with its code", () => {
    expect(cashfreePhone("+919876543210")).toBe("9876543210");
    expect(cashfreePhone("098765 43210")).toBe("9876543210");
    expect(cashfreePhone("+44 7700 900123")).toBe("+447700900123");
    expect(cashfreePhone("")).toBe("9999999999");
  });

  it("signs webhooks as its docs say: base64 HMAC-SHA256 of the timestamp and the raw body", async () => {
    const raw = '{"data":{"refund":{"refund_amount":170.00}}}';
    expect(await webhookSignature("secret", "1785401067911", raw)).toBe(createHmac("sha256", "secret").update(`1785401067911${raw}`).digest("base64"));
  });

  it("is the gateway when PAYMENT_PROVIDER isn't set", () => {
    expect(readEnv({}, "node").paymentProvider).toBe("cashfree");
    expect(readEnv({ PAYMENT_PROVIDER: " Razorpay " }, "node").paymentProvider).toBe("razorpay");
  });
});

describe("booking with Cashfree", () => {
  it("makes the order with the client's details, in rupees, open at least 16 minutes, and opens its window with the order's session", async () => {
    const created = await book();
    expect(created.checkout).toEqual({ provider: "cashfree", orderId: created.checkout.orderId, sessionId: `session_${created.checkout.orderId}`, mode: "sandbox" });
    expect(created.checkout.orderId).toMatch(/^VL-TEST\d+-[a-z0-9]{8}$/);
    // One call: the window's session comes with the new order.
    expect(world.cashfree).toHaveLength(1);
    const [call] = world.cashfree;
    expect(call).toMatchObject({ method: "POST", path: "/pg/orders", headers: { "x-api-version": CASHFREE_VERSION, "x-client-id": "TEST_APP_ID" } });
    expect(call!.body).toMatchObject({
      order_id: created.checkout.orderId,
      order_amount: 3299,
      order_currency: "INR",
      customer_details: { customer_phone: "9876543210", customer_email: "asha@example.com", customer_name: "Asha Patil" },
      order_meta: {
        return_url: `https://vidhilikhit.example/en/book/status/?id=${created.bookingId}`,
        notify_url: `${SUPABASE}/functions/v1/api/webhooks/cashfree`,
      },
      // The booking holds the time for 10 minutes; Cashfree's order stays open a little longer.
      order_expiry_time: new Date(clock + 16 * MINUTE).toISOString(),
      order_tags: { booking_id: created.bookingId, service: "career-consultation" },
    });
    expect((call!.body.customer_details as { customer_id: string }).customer_id).toMatch(/^c[0-9a-f]{40}$/);
    expect(paymentRow(created.bookingId)).toMatchObject({ provider: "cashfree", provider_order_id: created.checkout.orderId, status: "created" });
  });

  it("takes a finished payment window as paid only once Cashfree says so: charged at once, and a request for Siddhesh", async () => {
    const created = await book();
    const unpaid = await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: created.checkout.orderId } });
    expect(unpaid.status).toBe(400);
    expect(bookingRow(created.bookingId).status).toBe("held");

    paidAt(created.checkout.orderId);
    const paid = await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: created.checkout.orderId } });
    expect(((await paid.json()) as BookingResponse).booking).toMatchObject({ status: "awaiting_approval", payment: { status: "captured" } });
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "captured", provider_payment_id: "5114915011", method: "upi" });
    expect(history(created.bookingId)).toContain("payment_received");
    expect(world.emails.map((email) => email.key)).toContain(`received-${created.bookingId}`);
  });

  it("keeps Cashfree's reason when an attempt fails (the client's payment check)", async () => {
    const created = await book();
    world.settings.cashfreePayments[created.checkout.orderId] = [
      { cf_payment_id: "77", payment_status: "FAILED", payment_group: "upi", payment_time: "2026-11-02T08:01:00+05:30", error_details: { error_description: "INVALID / INCORRECT MPIN" } },
    ];
    const check = await get<PaymentCheckResponse>(`/bookings/${created.bookingId}/payment`);
    expect(check).toMatchObject({ state: "failed", booking: { payment: { status: "failed", failureReason: "INVALID / INCORRECT MPIN" } } });
  });

  it("records a payment from the webhook when the window never reported it; refuses one signed with anything else", async () => {
    const created = await book();
    const raw = JSON.stringify({
      data: {
        order: { order_id: created.checkout.orderId, order_amount: 3299 },
        payment: { cf_payment_id: 5114915011, payment_status: "SUCCESS", payment_amount: 3299, payment_group: "credit_card" },
      },
      event_time: "2026-11-02T08:02:00+05:30",
      type: "PAYMENT_SUCCESS_WEBHOOK",
    });
    expect((await webhook(raw, "someone-else")).status).toBe(400);
    expect(bookingRow(created.bookingId).status).toBe("held");

    expect((await webhook(raw)).status).toBe(200);
    expect(bookingRow(created.bookingId).status).toBe("awaiting_approval");
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "captured", provider_payment_id: "5114915011", method: "card" });
    // Sent again (Cashfree retries): nothing happens twice.
    await webhook(raw);
    expect(world.emails.filter((email) => email.key === `received-${created.bookingId}`)).toHaveLength(1);
  });

  it("notes a payment the client gave up on, with Cashfree's words", async () => {
    const created = await book();
    const raw = JSON.stringify({
      data: { order: { order_id: created.checkout.orderId }, payment: { cf_payment_id: "88", payment_status: "USER_DROPPED", payment_message: "User dropped and did not complete the two factor authentication" } },
      type: "PAYMENT_USER_DROPPED_WEBHOOK",
    });
    await webhook(raw);
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "failed", failure_reason: "User dropped and did not complete the two factor authentication" });
    expect(bookingRow(created.bookingId).status).toBe("held");
  });

  it("keeps what the client paid when a Cashfree offer took some off, and refunds exactly that", async () => {
    const created = await book();
    const raw = JSON.stringify({
      data: {
        order: { order_id: created.checkout.orderId, order_amount: 3299 },
        payment: { cf_payment_id: 5114915012, payment_status: "SUCCESS", payment_amount: 2799, payment_group: "upi" },
        payment_offers: [
          {
            offer_id: "1228d334-f",
            offer_type: "DISCOUNT",
            offer_meta: { offer_title: "Diwali Offer", offer_code: "DIWALI" },
            offer_redemption: { redemption_status: "SUCCESS", discount_amount: 500, cashback_amount: 0 },
          },
        ],
      },
      type: "PAYMENT_SUCCESS_WEBHOOK",
    });
    expect((await webhook(raw)).status).toBe(200);
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "captured", amount_paise: 279_900, order_paise: 329_900, gateway_offer: "Diwali Offer" });
    expect(bookingRow(created.bookingId)).toMatchObject({ status: "awaiting_approval", amount_paise: 279_900, gateway_discount_paise: 50_000, gateway_offer: "Diwali Offer" });
    expect(history(created.bookingId)).toContain("gateway_offer");
    const details = { provider: "cashfree", id: "1228d334-f", code: "DIWALI", title: "Diwali Offer", description: null, type: "DISCOUNT", discountPaise: 50_000, cashbackPaise: 0 };
    expect(paymentRow(created.bookingId).gateway_offer_details).toEqual(details);
    expect(bookingRow(created.bookingId).gateway_offer_details).toEqual(details);
    expect(world.emails.find((email) => email.key === `received-${created.bookingId}`)?.text).toContain("2,799");

    await post(`/admin/bookings/${created.bookingId}/decline`, { note: "" }, "owner-token");
    expect(world.cashfree.at(-1)).toMatchObject({ path: `/pg/orders/${created.checkout.orderId}/refunds`, body: { refund_amount: 2799 } });
  });

  it("keeps a cashback offer, which takes nothing off what was paid", async () => {
    const created = await book();
    const raw = JSON.stringify({
      data: {
        order: { order_id: created.checkout.orderId },
        payment: { cf_payment_id: 9, payment_status: "SUCCESS", payment_amount: 3299, payment_group: "credit_card" },
        payment_offers: [
          {
            offer_id: "cb-77",
            offer_type: "CASHBACK",
            offer_meta: { offer_title: "HDFC cashback", offer_description: "₹150 back on HDFC cards", offer_code: "HDFCCB" },
            offer_redemption: { redemption_status: "SUCCESS", discount_amount: 0, cashback_amount: "150.00" },
          },
        ],
      },
      type: "PAYMENT_SUCCESS_WEBHOOK",
    });
    await webhook(raw);
    expect(bookingRow(created.bookingId)).toMatchObject({
      amount_paise: 329_900,
      gateway_discount_paise: 0,
      gateway_offer: "HDFC cashback",
      gateway_offer_details: { provider: "cashfree", id: "cb-77", code: "HDFCCB", title: "HDFC cashback", description: "₹150 back on HDFC cards", type: "CASHBACK", discountPaise: 0, cashbackPaise: 15_000 },
    });
    expect(paymentRow(created.bookingId)).toMatchObject({ amount_paise: 329_900, gateway_offer: "HDFC cashback" });
    expect(history(created.bookingId)).toContain("gateway_cashback");
  });

  it("reads the amount from Cashfree when the payment window reports it, too", async () => {
    const created = await book();
    world.settings.cashfreePayments[created.checkout.orderId] = [{ cf_payment_id: 7, payment_status: "SUCCESS", payment_amount: 2969.0, payment_group: "upi" }];
    await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: created.checkout.orderId } });
    expect(bookingRow(created.bookingId)).toMatchObject({ amount_paise: 296_900, gateway_discount_paise: 33_000, gateway_offer: null });
    // The webhook arriving after changes nothing.
    const raw = JSON.stringify({ data: { order: { order_id: created.checkout.orderId }, payment: { cf_payment_id: 7, payment_status: "SUCCESS", payment_amount: 2969 } }, type: "PAYMENT_SUCCESS_WEBHOOK" });
    await webhook(raw);
    expect(paymentRow(created.bookingId)).toMatchObject({ amount_paise: 296_900, order_paise: 329_900 });
  });

  it("confirms without charging again (Cashfree charged it already)", async () => {
    const created = await bookAndPay();
    const response = await post(`/admin/bookings/${created.bookingId}/confirm`, {}, "owner-token");
    expect(response.status).toBe(200);
    expect(bookingRow(created.bookingId).status).toBe("confirmed");
    expect(world.cashfree.every((call) => call.method === "GET" || call.path === "/pg/orders")).toBe(true);
  });

  it("declining refunds it all through Cashfree; the client's page shows it on its way until Cashfree's webhook says it's done", async () => {
    const created = await bookAndPay();
    await post(`/admin/bookings/${created.bookingId}/decline`, { note: "" }, "owner-token");
    expect(bookingRow(created.bookingId).status).toBe("declined");
    const refundCall = world.cashfree.at(-1)!;
    expect(refundCall).toMatchObject({ method: "POST", path: `/pg/orders/${created.checkout.orderId}/refunds`, body: { refund_amount: 3299, refund_speed: "STANDARD", refund_note: "Refund: declined" } });
    expect(refundCall.body.refund_id).toMatch(/^rf-[a-z0-9]{16}$/);
    expect(refundCall.headers["x-idempotency-key"]).toBe(refundCall.body.refund_id);

    const pending = await get<BookingResponse>(`/bookings/${created.bookingId}`);
    expect(pending.booking.payment).toMatchObject({ status: "captured", refundedPaise: 0, refundingPaise: 329_900 });

    // Cashfree's refund webhook sends its ids as numbers and the amount with decimals.
    const refundId = String(world.tables.refunds![0]!.provider_refund_id);
    const raw = `{"data":{"refund":{"cf_refund_id":${refundId},"cf_payment_id":5114915011,"refund_id":"${String(refundCall.body.refund_id)}","order_id":"${created.checkout.orderId}","refund_amount":3299.00,"refund_currency":"INR","refund_status":"SUCCESS","refund_type":"MERCHANT_INITIATED"}},"event_time":"2026-11-02T09:00:00+05:30","type":"REFUND_STATUS_WEBHOOK"}`;
    expect((await webhook(raw)).status).toBe(200);
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "refunded", refunded_paise: 329_900 });
    const done = await get<BookingResponse>(`/bookings/${created.bookingId}`);
    expect(done.booking.payment).toMatchObject({ status: "refunded", refundingPaise: 0 });
  });

  it("refunds a cancelled request in full, never as a late cancellation", async () => {
    world.tables.profiles!.push({ id: "user-client", email: "asha@example.com" });
    const created = await book();
    bookingRow(created.bookingId).user_id = "user-client";
    paidAt(created.checkout.orderId);
    await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: created.checkout.orderId } });
    const cancel = await post(`/bookings/${created.bookingId}/cancel`, {}, "client-token");
    expect(await cancel.json()).toMatchObject({ terms: { kind: "refund", percent: 100, amountPaise: 329_900 } });
    expect(world.cashfree.at(-1)).toMatchObject({ path: `/pg/orders/${created.checkout.orderId}/refunds`, body: { refund_amount: 3299 } });
    expect((await get<BookingResponse>(`/bookings/${created.bookingId}`)).booking).toMatchObject({ status: "cancelled", payment: { refundingPaise: 329_900 } });
  });

  it("makes payment links with Cashfree, open until the deadline Siddhesh chose", async () => {
    const payBy = new Date(clock + 6 * 60 * MINUTE).toISOString();
    const made: CreateOwnerBookingRequest = {
      service: "career-consultation",
      startsAt: TUESDAY_10,
      locale: "hi",
      contact: { name: "Asha Patil", email: "asha@example.com", phone: "" },
      details: {},
      payment: { kind: "link", amountPaise: 219_900, payBy },
      notify: false,
    };
    const body = (await (await post("/admin/bookings", made, "owner-token")).json()) as CreateOwnerBookingResponse;
    expect(world.cashfree[0]!.body).toMatchObject({
      order_amount: 2199,
      order_expiry_time: payBy,
      customer_details: { customer_phone: "9999999999" },
      order_meta: { return_url: `https://vidhilikhit.example/hi/book/status/?id=${body.booking.id}` },
    });
    const checkout = await get<BookingCheckoutResponse>(`/bookings/${body.booking.id}/checkout`);
    expect(checkout.checkout).toMatchObject({ provider: "cashfree", sessionId: `session_${String(paymentRow(body.booking.id).provider_order_id)}`, mode: "sandbox" });

    // Paid: confirmed at once, nothing charged later.
    paidAt(String(paymentRow(body.booking.id).provider_order_id));
    await post("/bookings/verify", { bookingId: body.booking.id, result: { order_id: String(paymentRow(body.booking.id).provider_order_id) } });
    expect(bookingRow(body.booking.id).status).toBe("confirmed");
  });

  it("says why Cashfree refused an order", async () => {
    const wrong = createApp(readEnv({ ...keys, PAYMENT_PROVIDER: "cashfree", CASHFREE_CLIENT_SECRET: "not-the-secret" }, "node"), world.fetcher, () => clock);
    const response = await wrong.request("/api/bookings/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order()) });
    expect(response.status).toBe(502);
    const [held] = world.tables.bookings!;
    expect(held).toMatchObject({ status: "expired" });
    expect(world.tables.booking_events!.find((event) => event.kind === "order_failed")?.note).toBe("authentication Failed");
  });

  it("lets owners choose the gateway in Settings: new orders follow, each payment keeps its own", async () => {
    const gateways = async (token: string) => app.request("/api/admin/payments/gateway", { headers: { Authorization: `Bearer ${token}` } });
    const choose = (provider: string, token = "owner-token") => post("/admin/payments/gateway", { provider }, token);

    // Nothing chosen yet: the PAYMENT_PROVIDER secret decides.
    expect(await (await gateways("owner-token")).json()).toEqual({
      ok: true,
      current: "cashfree",
      changedBy: null,
      changedAt: null,
      gateways: [
        { id: "cashfree", configured: true, canHold: false, live: false },
        { id: "razorpay", configured: true, canHold: true, live: false },
        // No PhonePe keys in this test: listed, but it can't be chosen.
        { id: "phonepe", configured: false, canHold: false, live: false },
      ],
    } satisfies PaymentGatewaysResponse);
    expect((await gateways("team-token")).status).toBe(403);
    expect((await choose("razorpay", "team-token")).status).toBe(403);
    expect((await choose("paypal")).status).toBe(400);

    const paidWithCashfree = await bookAndPay();
    expect(await (await choose("razorpay")).json()).toMatchObject({ current: "razorpay", changedBy: "owner@example.com", changedAt: new Date(clock).toISOString() });
    const next = (await (await post("/bookings/order", order({ startsAt: "2026-11-03T05:30:00.000Z" }))).json()) as CreateOrderResponse;
    expect(next.checkout).toMatchObject({ provider: "razorpay", publicKey: "rzp_test_key" });
    expect(paymentRow(next.bookingId).provider).toBe("razorpay");

    // The Cashfree payment is still refunded with Cashfree.
    await post(`/admin/bookings/${paidWithCashfree.bookingId}/decline`, { note: "" }, "owner-token");
    expect(world.cashfree.at(-1)).toMatchObject({ path: `/pg/orders/${paidWithCashfree.checkout.orderId}/refunds` });
  });

  it("won't switch to a gateway without its keys", async () => {
    app = createApp(readEnv({ ...keys, PAYMENT_PROVIDER: "cashfree", RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "" }, "node"), world.fetcher, () => clock);
    const refused = await post("/admin/payments/gateway", { provider: "razorpay" }, "owner-token");
    expect(refused.status).toBe(409);
    expect(world.tables.payment_settings).toEqual([]);
    const listed = (await (await app.request("/api/admin/payments/gateway", { headers: { Authorization: "Bearer owner-token" } })).json()) as PaymentGatewaysResponse;
    expect(listed.gateways.find((gateway) => gateway.id === "razorpay")).toMatchObject({ configured: false });
  });

  it("still settles orders made with Razorpay before the switch, with Razorpay", async () => {
    const before = createApp({ ...env, paymentProvider: "razorpay" }, world.fetcher, () => clock);
    const created = (await (await before.request("/api/bookings/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order()) })).json()) as CreateOrderResponse;
    const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|pay_TESTOLD01`);
    await before.request("/api/bookings/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: created.bookingId, result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTOLD01", razorpay_signature: signature } }),
    });
    // Now on Cashfree: confirming the old request charges it with Razorpay.
    await post(`/admin/bookings/${created.bookingId}/confirm`, {}, "owner-token");
    expect(world.razorpay.at(-1)).toMatchObject({ path: "/v1/payments/pay_TESTOLD01/capture" });
    expect(world.cashfree).toHaveLength(0);
  });
});

describe("gateway health (the dashboard's status card)", () => {
  const health = async (token = "owner-token") =>
    (await app.request("/api/admin/payments/health", { headers: { Authorization: `Bearer ${token}` } })) as Response;

  it("pings every gateway live and says which new orders use, to owners only", async () => {
    const response = await health();
    expect(response.status).toBe(200);
    const body = (await response.json()) as PaymentsHealthResponse;
    expect(body.current).toBe("cashfree");
    expect(body.checkedAt).toBeTruthy();
    const byId = Object.fromEntries(body.gateways.map((gateway) => [gateway.id, gateway]));
    expect(byId.cashfree).toMatchObject({ ok: true, configured: true });
    expect(byId.razorpay).toMatchObject({ ok: true, configured: true });
    // A real authenticated read happened for each (an order probe for Cashfree, a payments list for Razorpay).
    expect(world.cashfree.some((call) => call.method === "GET" && call.path.includes("/orders/healthcheck"))).toBe(true);
    expect(world.razorpay.some((call) => call.path.endsWith("/payments"))).toBe(true);
  });

  it("marks a gateway down when it refuses, with its message", async () => {
    world.settings.razorpayDown = true;
    const body = (await (await health()).json()) as PaymentsHealthResponse;
    const razorpay = body.gateways.find((gateway) => gateway.id === "razorpay")!;
    expect(razorpay).toMatchObject({ ok: false, configured: true });
    expect(razorpay.message).toBeTruthy();
    // The one in use is still up, so the owner can see it's safe to switch to it.
    expect(body.gateways.find((gateway) => gateway.id === "cashfree")).toMatchObject({ ok: true });
  });

  it("is owners only (the team can't)", async () => {
    expect((await health("team-token")).status).toBe(403);
    expect((await health("client-token")).status).toBe(403);
  });
});
