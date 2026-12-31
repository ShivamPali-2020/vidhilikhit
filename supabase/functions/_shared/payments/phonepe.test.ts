import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type {
  BookingCheckoutResponse,
  BookingResponse,
  CreateOrderRequest,
  CreateOrderResponse,
  CreateOwnerBookingRequest,
  CreateOwnerBookingResponse,
  PaymentCheckResponse,
  PaymentsHealthResponse,
  QuoteResponse,
} from "../../../../src/types/api.ts";
import { createApp } from "../app.ts";
import { readEnv } from "../env.ts";
import { createWorld, SUPABASE } from "../test-fakes.ts";
import { forgetPhonePeTokens, phonepeMethod, phonepeWebhookAuth } from "./phonepe.ts";

const keys = {
  SUPABASE_URL: SUPABASE,
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "razorpay-secret",
  RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
  CASHFREE_CLIENT_ID: "TEST_APP_ID",
  CASHFREE_CLIENT_SECRET: "cashfree-secret",
  PHONEPE_CLIENT_ID: "TEST_CLIENT",
  PHONEPE_CLIENT_SECRET: "phonepe-secret",
  PHONEPE_CLIENT_VERSION: "1",
  PHONEPE_WEBHOOK_USERNAME: "vidhilikhit",
  PHONEPE_WEBHOOK_PASSWORD: "webhook-password",
  CRON_SECRET: "cron-secret",
  RESEND_API_KEY: "re_test",
  SITE_URL: "https://vidhilikhit.example",
};
const env = readEnv({ ...keys, PAYMENT_PROVIDER: "phonepe" }, "node");

/** Monday 2 November 2026, 8 am IST. */
let clock = Date.parse("2026-11-02T08:00:00+05:30");
const MINUTE = 60_000;
/** Tuesday 10:00 IST: an open time. */
const TUESDAY_10 = "2026-11-03T04:30:00.000Z";

let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  clock = Date.parse("2026-11-02T08:00:00+05:30");
  forgetPhonePeTokens();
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
const get = async <T>(path: string, token?: string) => (await (await app.request(`/api${path}`, token ? { headers: { Authorization: `Bearer ${token}` } } : {})).json()) as T;

const book = async () => (await (await post("/bookings/order", order())).json()) as CreateOrderResponse;
/** PhonePe says the order was paid (as its window or webhook would report). */
const paidAt = (orderId: string, transactionId = "OM2611020801", mode = "UPI_INTENT") => {
  world.settings.phonepeStatus[orderId] = {
    state: "COMPLETED",
    paymentDetails: [{ transactionId, paymentMode: mode, timestamp: clock, amount: 329_900, state: "COMPLETED" }],
  };
};
const orderIdOf = (created: CreateOrderResponse) => created.checkout.orderId;
/** Books and pays through the payment window. */
const bookAndPay = async () => {
  const created = await book();
  paidAt(orderIdOf(created));
  await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: orderIdOf(created) } });
  return created;
};
/** A webhook as PhonePe sends it: SHA-256 of "username:password" in the Authorization header. */
const webhook = async (event: object, username = "vidhilikhit", password = "webhook-password") =>
  post("/webhooks/phonepe", JSON.stringify(event), undefined, { Authorization: await phonepeWebhookAuth(username, password) });

const bookingRow = (id: string) => world.tables.bookings!.find((row) => row.id === id)!;
const paymentRow = (id: string) => world.tables.payments!.find((row) => row.booking_id === id)!;
const history = (id: string) => world.tables.booking_events!.filter((row) => row.booking_id === id).map((row) => row.kind);
const calls = (path: string) => world.phonepe.filter((call) => call.path.startsWith(path));

describe("PhonePe's own rules", () => {
  it("authenticates webhooks with SHA-256 (hex) of username:password", async () => {
    expect(await phonepeWebhookAuth("user", "pass")).toBe(createHash("sha256").update("user:pass").digest("hex"));
  });

  it("reads its payment modes as the dashboard's words", () => {
    expect(phonepeMethod("UPI_INTENT")).toBe("upi");
    expect(phonepeMethod("UPI_QR")).toBe("upi");
    expect(phonepeMethod("CARD")).toBe("card");
    expect(phonepeMethod("NET_BANKING")).toBe("netbanking");
    expect(phonepeMethod(null)).toBeNull();
  });

  it("is read from the PHONEPE_* secrets, sandbox unless told otherwise", () => {
    expect(env).toMatchObject({ phonepeClientId: "TEST_CLIENT", phonepeClientVersion: "1", phonepeEnv: "sandbox" });
    expect(readEnv({ PHONEPE_ENV: " Production " }, "node").phonepeEnv).toBe("production");
    expect(readEnv({}, "node").phonepeClientVersion).toBe("1");
  });
});

describe("booking with PhonePe", () => {
  it("makes the order in paise, open at least 16 minutes, keeps its page, and opens its window on that page", async () => {
    const created = await book();
    expect(created.checkout).toEqual({ provider: "phonepe", orderId: orderIdOf(created), tokenUrl: `https://mercury-uat.phonepe.com/transact/uat_v2?token=${orderIdOf(created)}` });
    expect(orderIdOf(created)).toMatch(/^VL-TEST\d+-[a-z0-9]{8}$/);

    const [token, pay] = world.phonepe;
    expect(token).toMatchObject({ method: "POST", path: "/v1/oauth/token", body: { client_id: "TEST_CLIENT", client_version: "1", grant_type: "client_credentials" } });
    expect(pay).toMatchObject({ method: "POST", path: "/checkout/v2/pay", headers: { authorization: "O-Bearer pp-token-1" } });
    expect(pay!.body).toMatchObject({
      merchantOrderId: orderIdOf(created),
      amount: 329_900,
      // The booking holds the time for 10 minutes; PhonePe's order stays open a little longer.
      expireAfter: 16 * 60,
      paymentFlow: { type: "PG_CHECKOUT", merchantUrls: { redirectUrl: `https://vidhilikhit.example/en/book/status/?id=${created.bookingId}` } },
      metaInfo: { udf1: `booking_id:${created.bookingId}` },
    });
    expect(paymentRow(created.bookingId)).toMatchObject({
      provider: "phonepe",
      provider_order_id: orderIdOf(created),
      status: "created",
      checkout_url: created.checkout.provider === "phonepe" ? created.checkout.tokenUrl : "",
      checkout_expires_at: new Date(clock + 16 * MINUTE).toISOString(),
    });
  });

  it("keeps its token between orders", async () => {
    await book();
    await post("/bookings/order", order({ contact: { name: "Ravi", email: "ravi@example.com", phone: "+919800000000" }, startsAt: "2026-11-03T05:30:00.000Z" }));
    expect(calls("/v1/oauth/token")).toHaveLength(1);
  });

  it("takes a finished payment window as paid only once PhonePe says so: charged at once, and a request for Siddhesh", async () => {
    const created = await book();
    const unpaid = await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: orderIdOf(created) } });
    expect(unpaid.status).toBe(400);
    expect(bookingRow(created.bookingId).status).toBe("held");

    paidAt(orderIdOf(created));
    const paid = await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: orderIdOf(created) } });
    expect(((await paid.json()) as BookingResponse).booking).toMatchObject({ status: "awaiting_approval", payment: { status: "captured" } });
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "captured", provider_payment_id: "OM2611020801", method: "upi" });
    expect(history(created.bookingId)).toContain("payment_received");
    expect(calls(`/checkout/v2/order/${orderIdOf(created)}/status`)[0]!.path).toContain("details=true");
  });

  it("keeps PhonePe's reason when an attempt fails (the client's payment check)", async () => {
    const created = await book();
    world.settings.phonepeStatus[orderIdOf(created)] = {
      state: "FAILED",
      errorContext: { errorCode: "PAYMENT_DECLINED", description: "Payment declined by the bank" },
      paymentDetails: [{ transactionId: "OM77", paymentMode: "CARD", timestamp: clock, amount: 329_900, state: "FAILED", errorCode: "PAYMENT_DECLINED" }],
    };
    const check = await get<PaymentCheckResponse>(`/bookings/${created.bookingId}/payment`);
    expect(check).toMatchObject({ state: "failed", booking: { payment: { status: "failed", failureReason: "Payment declined by the bank" } } });
  });

  it("records a payment from the webhook when the window never reported it; refuses one with the wrong credentials", async () => {
    const created = await book();
    const event = {
      event: "checkout.order.completed",
      payload: {
        orderId: "OMO1",
        merchantId: "TEST",
        merchantOrderId: orderIdOf(created),
        state: "COMPLETED",
        amount: 329_900,
        paymentDetails: [{ transactionId: "OM2611020802", paymentMode: "CARD", timestamp: clock, amount: 329_900, state: "COMPLETED" }],
      },
    };
    expect((await webhook(event, "vidhilikhit", "guess")).status).toBe(400);
    expect((await post("/webhooks/phonepe", JSON.stringify(event))).status).toBe(400);
    expect(bookingRow(created.bookingId).status).toBe("held");

    expect((await webhook(event)).status).toBe(200);
    expect(bookingRow(created.bookingId).status).toBe("awaiting_approval");
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "captured", provider_payment_id: "OM2611020802", method: "card" });
    // Sent again: nothing happens twice.
    await webhook(event);
    expect(world.emails.filter((email) => email.key === `received-${created.bookingId}`)).toHaveLength(1);
  });

  it("goes by the payload's state, not the event's name, and notes a failed one with its reason", async () => {
    const created = await book();
    await webhook({ event: "checkout.order.completed", payload: { merchantOrderId: orderIdOf(created), state: "PENDING", paymentDetails: [] } });
    expect(bookingRow(created.bookingId).status).toBe("held");
    // The dashboard's name for it (`pg.order.*`); the docs say `checkout.order.*`, taken too (above).
    await webhook({
      event: "pg.order.failed",
      payload: {
        merchantOrderId: orderIdOf(created),
        state: "FAILED",
        errorCode: "TXN_AUTO_FAILED",
        paymentDetails: [{ transactionId: "OM88", paymentMode: "UPI_COLLECT", state: "FAILED", errorCode: "AUTHORIZATION_ERROR", detailedErrorCode: "ZM" }],
      },
    });
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "failed", failure_reason: "Zm" });
    expect(bookingRow(created.bookingId).status).toBe("held");
  });

  it("confirms without charging again (PhonePe charged it already)", async () => {
    const created = await bookAndPay();
    const response = await post(`/admin/bookings/${created.bookingId}/confirm`, {}, "owner-token");
    expect(response.status).toBe(200);
    expect(bookingRow(created.bookingId).status).toBe("confirmed");
    expect(calls("/payments/v2/refund")).toHaveLength(0);
  });

  it("declining refunds it all through PhonePe; the refund webhook settles it", async () => {
    const created = await bookAndPay();
    await post(`/admin/bookings/${created.bookingId}/decline`, { note: "" }, "owner-token");
    expect(bookingRow(created.bookingId).status).toBe("declined");
    const [refundCall] = calls("/payments/v2/refund");
    expect(refundCall!.body).toMatchObject({ originalMerchantOrderId: orderIdOf(created), amount: 329_900 });
    const merchantRefundId = String(refundCall!.body.merchantRefundId);
    expect(merchantRefundId).toMatch(/^rf-[a-z0-9]{16}$/);
    expect(world.tables.refunds![0]).toMatchObject({ provider_refund_id: merchantRefundId, status: "pending" });
    expect((await get<BookingResponse>(`/bookings/${created.bookingId}`)).booking.payment).toMatchObject({ refundingPaise: 329_900 });

    expect(
      (
        await webhook({
          event: "pg.refund.completed",
          payload: { merchantId: "TEST", merchantRefundId, originalMerchantOrderId: orderIdOf(created), refundId: "OMR9", amount: 329_900, state: "COMPLETED" },
        })
      ).status,
    ).toBe(200);
    expect(paymentRow(created.bookingId)).toMatchObject({ status: "refunded", refunded_paise: 329_900 });
  });

  it("makes payment links that reopen PhonePe's page, and a new order once that one ran out", async () => {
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
    const first = String(paymentRow(body.booking.id).provider_order_id);
    // PhonePe keeps an order open an hour at most.
    expect(world.phonepeOrders[first]).toMatchObject({ amount: 219_900, expireAfter: 3600 });

    // Opened within the hour: the same order and page, no new call to PhonePe.
    const before = world.phonepe.length;
    const again = await get<BookingCheckoutResponse>(`/bookings/${body.booking.id}/checkout`);
    expect(again.checkout).toEqual({ provider: "phonepe", orderId: first, tokenUrl: `https://mercury-uat.phonepe.com/transact/uat_v2?token=${first}` });
    expect(world.phonepe.length).toBe(before);

    // Two hours later: the old order can't take payments, so a new one, kept with the payment.
    clock += 2 * 60 * MINUTE;
    const later = await get<BookingCheckoutResponse>(`/bookings/${body.booking.id}/checkout`);
    const second = String(paymentRow(body.booking.id).provider_order_id);
    expect(second).not.toBe(first);
    expect(later.checkout).toMatchObject({ provider: "phonepe", orderId: second });
    expect(world.phonepeOrders[second]).toMatchObject({ amount: 219_900 });
    expect(paymentRow(body.booking.id).checkout_expires_at).toBe(new Date(clock + 60 * MINUTE).toISOString());

    // Paid on the new order: confirmed at once.
    world.settings.phonepeStatus[second] = { state: "COMPLETED", paymentDetails: [{ transactionId: "OM5", paymentMode: "UPI_QR", amount: 219_900, state: "COMPLETED" }] };
    await post("/bookings/verify", { bookingId: body.booking.id, result: { order_id: second } });
    expect(bookingRow(body.booking.id).status).toBe("confirmed");
  });

  it("won't make a new order while a payment is still on its way on the old one", async () => {
    const payBy = new Date(clock + 6 * 60 * MINUTE).toISOString();
    const body = (await (
      await post(
        "/admin/bookings",
        { service: "career-consultation", startsAt: TUESDAY_10, locale: "en", contact: { name: "Asha", email: "asha@example.com", phone: "" }, details: {}, payment: { kind: "link", amountPaise: 219_900, payBy }, notify: false },
        "owner-token",
      )
    ).json()) as CreateOwnerBookingResponse;
    const first = String(paymentRow(body.booking.id).provider_order_id);
    world.settings.phonepeStatus[first] = { state: "PENDING", paymentDetails: [{ transactionId: "OM6", paymentMode: "UPI_COLLECT", state: "PENDING" }] };
    clock += 2 * 60 * MINUTE;
    const response = await app.request(`/api/bookings/${body.booking.id}/checkout`);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "payment_in_progress" } });
    expect(paymentRow(body.booking.id).provider_order_id).toBe(first);
  });

  /** Paying again on the booking page. */
  const again = (id: string) => app.request(`/api/bookings/${id}/checkout?again=1`);
  const declined = { transactionId: "OM77", paymentMode: "CARD", timestamp: 1, amount: 329_900, state: "FAILED", errorCode: "PAYMENT_DECLINED" };

  it("opens the same order again after the client closed the window: one order, one question to PhonePe", async () => {
    const created = await book();
    const before = world.phonepe.length;
    const body = (await (await again(created.bookingId)).json()) as BookingCheckoutResponse;
    expect(body.checkout).toEqual(created.checkout);
    expect(world.phonepe.length).toBe(before + 1);
    expect(calls("/checkout/v2/pay")).toHaveLength(1);
    // The booking page knows who's paying: their details aren't given out with the id.
    expect(body.contact).toEqual({ name: "", email: "", phone: "" });
  });

  it("opens the same order again when only a try failed and PhonePe still takes payments on it", async () => {
    const created = await book();
    world.settings.phonepeStatus[orderIdOf(created)] = { state: "PENDING", paymentDetails: [declined] };
    expect((await get<PaymentCheckResponse>(`/bookings/${created.bookingId}/payment`)).state).toBe("failed");
    expect(((await (await again(created.bookingId)).json()) as BookingCheckoutResponse).checkout).toEqual(created.checkout);
    expect(calls("/checkout/v2/pay")).toHaveLength(1);
    // The new try is on its way: waiting, not "failed" for the old one.
    world.settings.phonepeStatus[orderIdOf(created)] = { state: "PENDING", paymentDetails: [declined, { transactionId: "OM78", paymentMode: "UPI_INTENT", state: "PENDING" }] };
    expect((await get<PaymentCheckResponse>(`/bookings/${created.bookingId}/payment`)).state).toBe("pending");
  });

  it("makes a new order once PhonePe failed the old one, and the check starts afresh; paying it makes the request", async () => {
    const created = await book();
    const first = orderIdOf(created);
    world.settings.phonepeStatus[first] = { state: "FAILED", paymentDetails: [declined] };
    expect((await get<PaymentCheckResponse>(`/bookings/${created.bookingId}/payment`)).state).toBe("failed");

    const body = (await (await again(created.bookingId)).json()) as BookingCheckoutResponse;
    const second = body.checkout.orderId;
    expect(second).not.toBe(first);
    expect(world.phonepeOrders[second]).toMatchObject({ amount: 329_900 });
    expect(paymentRow(created.bookingId)).toMatchObject({ provider_order_id: second, status: "created", failure_reason: null, provider_payment_id: null });
    expect((await get<PaymentCheckResponse>(`/bookings/${created.bookingId}/payment`)).state).toBe("pending");
    expect(history(created.bookingId)).toContain("payment_failed");

    paidAt(second);
    expect((await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: second } })).status).toBe(200);
    expect(bookingRow(created.bookingId).status).toBe("awaiting_approval");
  });

  it("makes a new order when PhonePe failed the order without any try (a cancelled window)", async () => {
    const created = await book();
    world.settings.phonepeStatus[orderIdOf(created)] = { state: "FAILED", paymentDetails: [] };
    expect(((await (await again(created.bookingId)).json()) as BookingCheckoutResponse).checkout.orderId).not.toBe(orderIdOf(created));
  });

  it("never opens another payment once one went through, or after the time held is over", async () => {
    const created = await book();
    paidAt(orderIdOf(created));
    const paid = await again(created.bookingId);
    expect(paid.status).toBe(409);
    expect(await paid.json()).toMatchObject({ error: { code: "payment_in_progress" } });
    expect(calls("/checkout/v2/pay")).toHaveLength(1);

    clock += 11 * MINUTE;
    expect(await (await again(created.bookingId)).json()).toMatchObject({ error: { code: "not_payable" } });
  });

  it("two retries at once leave one order to pay", async () => {
    const created = await book();
    world.settings.phonepeStatus[orderIdOf(created)] = { state: "FAILED", paymentDetails: [declined] };
    const answers = await Promise.all([again(created.bookingId), again(created.bookingId)]);
    const given = (await Promise.all(answers.filter((answer) => answer.ok).map((answer) => answer.json()))) as BookingCheckoutResponse[];
    expect(new Set(given.map((body) => body.checkout.orderId))).toEqual(new Set([paymentRow(created.bookingId).provider_order_id]));
  });

  it("names PhonePe in the quote, for the pay step's 'Payments secured by'", async () => {
    const quote = (await (await post("/bookings/quote", { service: "career-consultation" })).json()) as QuoteResponse;
    expect(quote).toMatchObject({ payPaise: 329_900, gateway: "phonepe" });
  });

  it("says why PhonePe refused the keys", async () => {
    const wrong = createApp(readEnv({ ...keys, PAYMENT_PROVIDER: "phonepe", PHONEPE_CLIENT_SECRET: "not-the-secret" }, "node"), world.fetcher, () => clock);
    const response = await wrong.request("/api/bookings/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order()) });
    expect(response.status).toBe(502);
    expect(world.tables.booking_events!.find((event) => event.kind === "order_failed")?.note).toBe("Client authentication failed");
  });
});

describe("PhonePe in Settings", () => {
  it("can be chosen, and switching to it rebuilds the website so its footer names it", async () => {
    const deploy = createApp(readEnv({ ...keys, PAYMENT_PROVIDER: "cashfree", DEPLOY_HOOK_URL: "https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/hook" }, "node"), world.fetcher, () => clock);
    const choose = (provider: string) =>
      deploy.request("/api/admin/payments/gateway", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer owner-token" }, body: JSON.stringify({ provider }) });
    expect((await choose("phonepe")).status).toBe(200);
    expect(world.deployHooks).toHaveLength(1);
    // The same again changes nothing, so no rebuild.
    await choose("phonepe");
    expect(world.deployHooks).toHaveLength(1);
    const quote = (await (await deploy.request("/api/bookings/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ service: "career-consultation" }) })).json()) as QuoteResponse;
    expect(quote.gateway).toBe("phonepe");
  });

  it("is up in the health card once PhonePe accepts the keys, and down with its words when not", async () => {
    const health = async (target = app) => (await (await target.request("/api/admin/payments/health", { headers: { Authorization: "Bearer owner-token" } })).json()) as PaymentsHealthResponse;
    expect((await health()).gateways.find((gateway) => gateway.id === "phonepe")).toMatchObject({ ok: true, configured: true, live: false });

    forgetPhonePeTokens();
    const wrong = createApp(readEnv({ ...keys, PAYMENT_PROVIDER: "phonepe", PHONEPE_CLIENT_SECRET: "nope" }, "node"), world.fetcher, () => clock);
    expect((await health(wrong)).gateways.find((gateway) => gateway.id === "phonepe")).toMatchObject({ ok: false, configured: true, message: "Client authentication failed" });
  });
});
