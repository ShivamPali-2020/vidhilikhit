import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261127090000_phonepe.sql`: PhonePe can be chosen, a payment keeps its
 * gateway's payment page (backend only), and anyone can read which gateway
 * new orders use (its id only).
 */
describe("PhonePe", () => {
  let t: TestDatabase;
  let owner: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("can be the gateway new orders use", async () => {
    await t.asOwner();
    await t.db.query("insert into public.payment_settings (provider, changed_by) values ('phonepe', 'siddhesh@example.com')");
    expect((await t.db.query("select provider from public.payment_settings")).rows).toEqual([{ provider: "phonepe" }]);
    await expect(t.db.query("update public.payment_settings set provider = 'paypal'")).rejects.toThrow(/check/);
  });

  it("tells anyone which gateway that is, and nothing else", async () => {
    await t.asAnon();
    expect((await t.db.query("select public.current_payment_gateway() as gateway")).rows).toEqual([{ gateway: "phonepe" }]);
    await expect(t.db.query("select provider from public.payment_settings")).rejects.toThrow(/permission denied/);
    await t.asUser(owner);
    expect((await t.db.query("select public.current_payment_gateway() as gateway")).rows).toEqual([{ gateway: "phonepe" }]);
  });

  it("gives none before an owner chooses", async () => {
    await t.asOwner();
    await t.db.query("delete from public.payment_settings");
    await t.asAnon();
    expect((await t.db.query("select public.current_payment_gateway() as gateway")).rows).toEqual([{ gateway: null }]);
  });

  it("keeps only an https payment page with a payment", async () => {
    await t.asOwner();
    const bookingId = await t.createBooking("asha@example.com");
    await t.db.query(
      `insert into public.payments (booking_id, provider, provider_order_id, amount_paise, checkout_url, checkout_expires_at)
       values ($1, 'phonepe', 'VL-1-abc', 110000, 'https://mercury-uat.phonepe.com/transact/pg?token=x', now() + interval '1 hour')`,
      [bookingId],
    );
    await expect(t.db.query("update public.payments set checkout_url = 'http://example.com/pay'")).rejects.toThrow(/check/);
    await t.asAnon();
    await expect(t.db.query("select checkout_url from public.payments")).rejects.toThrow(/permission denied/);
  });
});
