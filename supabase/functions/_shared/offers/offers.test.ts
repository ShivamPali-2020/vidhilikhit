import { beforeEach, describe, expect, it } from "vitest";
import type { BookingResponse, CreateOrderRequest, CreateOrderResponse, FreeRequestResponse, LiveOffersResponse, QuoteResponse } from "../../../../src/types/api.ts";
import { createApp } from "../app.ts";
import { readEnv } from "../env.ts";
import { createWorld, SUPABASE } from "../test-fakes.ts";

const env = readEnv(
  {
    SUPABASE_URL: SUPABASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
    CASHFREE_CLIENT_ID: "TEST_APP_ID",
    CASHFREE_CLIENT_SECRET: "cashfree-secret",
    RESEND_API_KEY: "re_test",
    SITE_URL: "https://vidhilikhit.example",
  },
  "node",
);

/** Monday 2 November 2026, 8 am IST. */
const clock = Date.parse("2026-11-02T08:00:00+05:30");
/** Tuesday 10:00 and 11:00 IST: open times. */
const TUESDAY_10 = "2026-11-03T04:30:00.000Z";
const TUESDAY_11 = "2026-11-03T05:30:00.000Z";

let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  world = createWorld(() => clock);
  app = createApp(env, world.fetcher, () => clock);
});

/** An offer as an owner saves it (a sale for everyone, 2 to 10 November, unless told otherwise). */
const offer = (fields: Record<string, unknown> = {}) => {
  const row = {
    id: crypto.randomUUID(),
    name: "Diwali offer",
    kind: "sale",
    code: null,
    discount_type: "flat",
    percent: null,
    max_discount_paise: null,
    flat_paise: 50_000,
    services: null,
    applies_to: "all",
    audience: "all",
    tag_id: null,
    chosen: [],
    starts_at: "2026-11-01T00:00:00+05:30",
    ends_at: "2026-11-10T00:00:00+05:30",
    max_uses: null,
    per_client: null,
    banner: false,
    paused: false,
    archived_at: null,
    ...fields,
  };
  world.tables.offers!.push(row);
  return row;
};
const code = (value: string, fields: Record<string, unknown> = {}) => offer({ kind: "code", code: value, per_client: 1, ...fields });

const order = (overrides: Partial<CreateOrderRequest> = {}): CreateOrderRequest => ({
  service: "career-consultation",
  startsAt: TUESDAY_10,
  locale: "en",
  contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
  details: { birth: { name: "Asha Patil", date: "1994-08-15", time: "06:45", place: { name: "Pusad", latitude: 19.91, longitude: 77.57, timeZone: "Asia/Kolkata" } } },
  ...overrides,
});
const post = (path: string, body: unknown, token?: string) =>
  app.request(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const quote = async (body: { service?: string; email?: string; code?: string } = {}) =>
  (await (await post("/bookings/quote", { service: "career-consultation", ...body })).json()) as QuoteResponse;
const codeStatus = async (typed: string, body: { service?: string; email?: string } = {}) => (await quote({ email: "asha@example.com", code: typed, ...body })).code?.status;
const errorCode = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

/** A booking Asha made before (a client, not new). */
const pastBooking = (email: string, status = "completed") =>
  world.tables.bookings!.push({
    id: crypto.randomUUID(),
    service_slug: "career-consultation",
    starts_at: "2026-10-01T04:30:00.000Z",
    ends_at: "2026-10-01T04:55:00.000Z",
    busy_until: "2026-10-01T04:55:00.000Z",
    status,
    contact_email: email,
    amount_paise: 329_900,
  });

describe("the sales the website shows", () => {
  it("lists sales running for everyone with each consultation's price, and codes in the banner", async () => {
    const sale = offer({ discount_type: "percent", percent: 15, flat_paise: null, services: ["career-consultation", "match-making"], banner: true });
    const banner = code("DIWALI", { banner: true });
    code("SECRET");
    offer({ name: "Loyal thanks", audience: "loyal" });
    offer({ name: "Paused", paused: true });
    offer({ name: "Over", ends_at: "2026-11-01T12:00:00+05:30" });
    offer({ name: "Gone", max_uses: 1 });
    pastBooking("ravi@example.com", "confirmed");
    world.tables.bookings!.at(-1)!.offer_id = world.tables.offers!.at(-1)!.id;

    const response = await app.request("/api/offers");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=60");
    const { offers } = (await response.json()) as LiveOffersResponse;
    expect(offers.map((item) => item.name)).toEqual(["Diwali offer", "Diwali offer"]);
    expect(offers.find((item) => item.id === sale.id)).toMatchObject({ kind: "sale", code: null, prices: { "career-consultation": 280_400, "match-making": 186_900 } });
    expect(offers.find((item) => item.id === banner.id)).toMatchObject({ kind: "code", code: "DIWALI", prices: {} });
  });
});

describe("a quote", () => {
  it("applies the sale running for everyone", async () => {
    offer();
    expect(await quote()).toMatchObject({ pricePaise: 329_900, discountPaise: 50_000, payPaise: 279_900, offer: { name: "Diwali offer", kind: "sale", personal: false }, code: null });
  });

  it("says plainly why a code didn't apply", async () => {
    code("LATER", { starts_at: "2026-11-05T00:00:00+05:30" });
    code("RESTING", { paused: true });
    code("OVER", { ends_at: "2026-11-01T12:00:00+05:30" });
    code("OLD", { archived_at: "2026-10-30T00:00:00Z" });
    code("VASTU", { services: ["vastu-shastra-consultation"] });
    code("FAMILY", { audience: "chosen", chosen: ["meera@example.com"] });
    const once = code("ONCE", { per_client: 1, max_uses: 5 });
    const few = code("FEW", { max_uses: 1, per_client: null });
    pastBooking("asha@example.com", "confirmed");
    world.tables.bookings!.at(-1)!.offer_id = once.id;
    pastBooking("ravi@example.com", "awaiting_approval");
    world.tables.bookings!.at(-1)!.offer_id = few.id;

    expect(await codeStatus("nothing")).toBe("unknown");
    expect(await codeStatus("no!")).toBe("unknown");
    expect(await codeStatus("later")).toBe("not_started");
    expect(await codeStatus("RESTING")).toBe("paused");
    expect(await codeStatus("OVER")).toBe("ended");
    expect(await codeStatus("OLD")).toBe("ended");
    expect(await codeStatus("VASTU")).toBe("not_for_this");
    expect(await codeStatus("FAMILY")).toBe("not_for_you");
    expect(await codeStatus("FAMILY", { email: "Meera@Example.com" })).toBe("applied");
    expect(await codeStatus("ONCE")).toBe("already_used");
    expect(await codeStatus("FEW")).toBe("used_up");
  });

  it("applies one offer, the one taking most off; a code still valid but beaten says so", async () => {
    offer({ flat_paise: 70_000 });
    code("SMALL", { flat_paise: 20_000 });
    code("BIG", { discount_type: "percent", percent: 30, flat_paise: null, max_discount_paise: 90_000 });
    expect(await quote({ code: "small" })).toMatchObject({ discountPaise: 70_000, offer: { kind: "sale" }, code: { code: "SMALL", status: "better_offer_applied" } });
    expect(await quote({ code: " big " })).toMatchObject({ discountPaise: 90_000, payPaise: 239_900, offer: { kind: "code", code: "BIG" }, code: { status: "applied" } });
  });

  it("gives new-client, Loyal, tag and hand-picked offers only to those clients, by their email", async () => {
    offer({ name: "Welcome", audience: "new", flat_paise: 30_000 });
    expect((await quote()).offer).toBeNull();
    expect((await quote({ email: "new@example.com" })).offer).toMatchObject({ name: "Welcome", personal: true });
    pastBooking("old@example.com");
    expect((await quote({ email: "old@example.com" })).offer).toBeNull();
    // A request that never went ahead doesn't count.
    pastBooking("tried@example.com", "declined");
    expect((await quote({ email: "tried@example.com" })).offer).toMatchObject({ name: "Welcome" });

    offer({ name: "Loyal thanks", audience: "loyal", flat_paise: 40_000 });
    world.tables.client_loyalty!.push({ email: "loyal@example.com", loyal: true });
    expect((await quote({ email: "loyal@example.com" })).offer).toMatchObject({ name: "Loyal thanks" });

    world.tables.client_tags!.push({ id: "tag-family", name: "Family" });
    world.tables.client_tag_members!.push({ tag_id: "tag-family", email: "cousin@example.com" });
    offer({ name: "Family", audience: "tag", tag_id: "tag-family", discount_type: "percent", percent: 100, flat_paise: null });
    expect(await quote({ email: "cousin@example.com" })).toMatchObject({ payPaise: 0, offer: { name: "Family" } });
    expect((await quote({ email: "loyal@example.com" })).offer?.name).toBe("Loyal thanks");
  });
});

describe("booking with an offer", () => {
  it("makes the gateway's order for the offer's price, keeping the price, the offer and what it took off", async () => {
    code("DIWALI", { flat_paise: 50_000 });
    const response = await post("/bookings/order", order({ code: "diwali", expectPaise: 279_900 }));
    const created = (await response.json()) as CreateOrderResponse;
    expect(created.amountPaise).toBe(279_900);
    expect(world.cashfree.find((call) => call.path === "/pg/orders")?.body).toMatchObject({ order_amount: 2799 });
    const booking = world.tables.bookings!.find((row) => row.id === created.bookingId)!;
    expect(booking).toMatchObject({ list_price_paise: 329_900, offer_label: "Diwali offer · DIWALI", offer_discount_paise: 50_000, amount_paise: 279_900 });
    // The whole offer as it was when booked: later edits to it change nothing here.
    expect(booking.offer_details).toEqual({ name: "Diwali offer", kind: "code", code: "DIWALI", audience: "all", discount: { type: "flat", flatPaise: 50_000 }, discountPaise: 50_000 });
    expect(world.tables.booking_events!.filter((row) => row.booking_id === created.bookingId).map((row) => [row.kind, row.note])).toEqual([["offer_applied", "Diwali offer · DIWALI"]]);
    expect((await (await app.request(`/api/bookings/${created.bookingId}`)).json()) as BookingResponse).toMatchObject({
      booking: { amountPaise: 279_900, pricePaise: 329_900, offer: { label: "Diwali offer · DIWALI", discountPaise: 50_000 }, gatewayOffer: null },
    });
  });

  it("refuses when the price isn't what the client was shown (the offer ended, or ran out a moment ago)", async () => {
    offer();
    const changed = await post("/bookings/order", order({ expectPaise: 329_900 }));
    expect(changed.status).toBe(409);
    expect(await errorCode(changed)).toBe("price_changed");

    world.tables.offers!.length = 0;
    const last = code("LAST", { max_uses: 1, per_client: null });
    const first = await post("/bookings/order", order({ code: "LAST", expectPaise: 279_900 }));
    expect(first.status).toBe(200);
    // Someone else's quote said it applied; by the time they pay, it's gone.
    const raced = await post("/bookings/order", order({ startsAt: TUESDAY_11, code: "LAST", contact: { name: "Ravi", email: "ravi@example.com", phone: "+919800000000" } }));
    expect((await raced.json()) as CreateOrderResponse).toMatchObject({ amountPaise: 329_900 });
    expect(world.tables.bookings!.filter((row) => row.offer_id === last.id)).toHaveLength(1);
  });

  it("gives an offer's use back when a request is declined", async () => {
    code("ONCE", { per_client: 1 });
    const created = (await (await post("/bookings/order", order({ code: "ONCE" }))).json()) as CreateOrderResponse;
    world.settings.cashfreePayments[created.checkout.orderId] = [{ cf_payment_id: 9, payment_status: "SUCCESS", payment_amount: 2799, payment_group: "upi" }];
    await post("/bookings/verify", { bookingId: created.bookingId, result: { order_id: created.checkout.orderId } });
    expect(await codeStatus("ONCE")).toBe("already_used");
    await post(`/admin/bookings/${created.bookingId}/decline`, { note: "" }, "owner-token");
    // What she paid (with the offer) is what comes back.
    expect(world.cashfree.at(-1)).toMatchObject({ path: `/pg/orders/${created.checkout.orderId}/refunds`, body: { refund_amount: 2799 } });
    expect(await codeStatus("ONCE")).toBe("applied");
  });
});

describe("a request an offer made free", () => {
  const family = () => offer({ name: "Family", audience: "chosen", chosen: ["asha@example.com"], discount_type: "percent", percent: 100, flat_paise: null });

  it("goes to Siddhesh without paying, and he confirms or declines it like any other", async () => {
    family();
    const response = await post("/bookings/order", order({ expectPaise: 0 }));
    const sent = (await response.json()) as FreeRequestResponse;
    expect(sent).toMatchObject({ ok: true, free: true, amountPaise: 0 });
    expect(world.cashfree).toEqual([]);
    expect(world.tables.payments).toEqual([]);
    const booking = world.tables.bookings!.find((row) => row.id === sent.bookingId)!;
    expect(booking).toMatchObject({ status: "awaiting_approval", paid_by: "free", amount_paise: 0, list_price_paise: 329_900, offer_label: "Family" });
    expect(booking.confirm_by).toBeTruthy();
    const received = world.emails.find((email) => email.key === `received-${sent.bookingId}`)!;
    expect(received.text).toContain("It's free with Family: there's nothing to pay.");
    expect(received.text).not.toContain("held");
    expect(world.emails.find((email) => email.key.startsWith(`owner-new-${sent.bookingId}`))?.text).toContain("It's free with Family, so nothing was paid.");

    const confirmed = await post(`/admin/bookings/${sent.bookingId}/confirm`, {}, "owner-token");
    expect(confirmed.status).toBe(200);
    expect(booking.status).toBe("confirmed");
  });

  it("keeps one free request waiting per client, and declining one refunds nothing", async () => {
    family();
    const sent = (await (await post("/bookings/order", order())).json()) as FreeRequestResponse;
    const again = await post("/bookings/order", order({ startsAt: TUESDAY_11 }));
    expect(again.status).toBe(409);
    expect(await errorCode(again)).toBe("free_waiting");

    await post(`/admin/bookings/${sent.bookingId}/decline`, { note: "Away that week" }, "owner-token");
    expect(world.tables.refunds).toEqual([]);
    const declined = world.emails.find((email) => email.key === `declined-${sent.bookingId}`)!;
    expect(declined.text).not.toMatch(/refund|released/i);
  });

  it("lets the client cancel their own free request", async () => {
    family();
    world.tables.profiles!.push({ id: "user-client", email: "asha@example.com" });
    const sent = (await (await post("/bookings/order", order(), "client-token")).json()) as FreeRequestResponse;
    const cancel = await post(`/bookings/${sent.bookingId}/cancel`, {}, "client-token");
    expect(cancel.status).toBe(200);
    expect(world.tables.bookings!.find((row) => row.id === sent.bookingId)?.status).toBe("cancelled");
    expect(world.emails.find((email) => email.key === `cancelled-${sent.bookingId}`)?.text).not.toMatch(/refund|released|held/i);
  });
});

describe("offers and combos", () => {
  beforeEach(() => {
    world.tables.site_content!.push({
      key: "services",
      published: { items: { "family-pack": { priceInr: 9999, durationMinutes: 75, categories: ["life"], icon: "chart", combo: { consultations: 3, form: [] } } } },
    });
  });
  const quoted = async (service: string) =>
    ((await (await post("/bookings/quote", { service })).json()) as { discountPaise: number }).discountPaise;

  it("covers combos too unless told otherwise", async () => {
    offer();
    expect(await quoted("family-pack")).toBe(50_000);
    expect(await quoted("career-consultation")).toBe(50_000);
  });

  it("can leave combos out, or be for combos only", async () => {
    const row = offer({ applies_to: "singles" });
    expect(await quoted("family-pack")).toBe(0);
    expect(await quoted("career-consultation")).toBe(50_000);
    row.applies_to = "combos";
    expect(await quoted("family-pack")).toBe(50_000);
    expect(await quoted("career-consultation")).toBe(0);
  });

  it("shows a combos-only sale's price on combos alone", async () => {
    offer({ applies_to: "combos" });
    const { offers } = (await (await app.request("/api/offers")).json()) as LiveOffersResponse;
    expect(offers[0]?.prices).toEqual({ "family-pack": 949_900 });
  });
});
