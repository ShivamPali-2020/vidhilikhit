import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261102090000_payment_providers.sql`: payments and refunds keep the
 * gateway they were made with and that gateway's ids, instead of columns
 * named after Razorpay.
 */
describe("payment gateways", () => {
  let t: TestDatabase;
  let first: string;
  let second: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    first = await t.createBooking("asha@example.com");
    second = await t.createBooking("ravi@example.com");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("records Razorpay for payments that don't say, and refuses a gateway id that isn't one", async () => {
    await t.asOwner();
    await t.db.query("insert into public.payments (booking_id, provider_order_id, amount_paise) values ($1, 'order_one', 1000)", [first]);
    expect((await t.db.query("select provider from public.payments where booking_id = $1", [first])).rows).toEqual([{ provider: "razorpay" }]);
    await expect(
      t.db.query("insert into public.payments (booking_id, provider, provider_order_id, amount_paise) values ($1, 'Pay Pal', 'x', 1000)", [second]),
    ).rejects.toThrow(/check constraint/);
  });

  it("keeps order ids unique within a gateway, not across gateways", async () => {
    await t.asOwner();
    await expect(
      t.db.query("insert into public.payments (booking_id, provider_order_id, amount_paise) values ($1, 'order_one', 1000)", [second]),
    ).rejects.toThrow(/unique/);
    await t.db.query("insert into public.payments (booking_id, provider, provider_order_id, amount_paise) values ($1, 'cashfree', 'order_one', 1000)", [second]);
    expect((await t.db.query("select count(*)::int as n from public.payments where provider_order_id = 'order_one'")).rows).toEqual([{ n: 2 }]);
  });

  it("names refunds by the gateway's id too", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("select id from public.payments where booking_id = $1", [first]);
    await t.db.query("insert into public.refunds (payment_id, provider_refund_id, amount_paise) values ($1, 'rfnd_one', 500)", [rows[0]?.id]);
    expect((await t.db.query("select provider_refund_id from public.refunds")).rows).toEqual([{ provider_refund_id: "rfnd_one" }]);
  });
});
