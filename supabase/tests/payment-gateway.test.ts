import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261106100000_payment_gateway.sql`: the gateway new orders use, one row,
 * kept by the backend; nobody reads or changes it from the website.
 */
describe("the payment gateway setting", () => {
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

  it("holds one gateway the backend knows", async () => {
    await t.asOwner();
    await t.db.query("insert into public.payment_settings (provider, changed_by) values ('cashfree', 'siddhesh@example.com')");
    await expect(t.db.query("insert into public.payment_settings (provider) values ('razorpay')")).rejects.toThrow(/duplicate key/);
    await expect(t.db.query("insert into public.payment_settings (id, provider) values (false, 'razorpay')")).rejects.toThrow(/check/);
    await expect(t.db.query("update public.payment_settings set provider = 'paypal'")).rejects.toThrow(/check/);
    await t.db.query("update public.payment_settings set provider = 'razorpay'");
    expect((await t.db.query("select provider from public.payment_settings")).rows).toEqual([{ provider: "razorpay" }]);
  });

  it("is closed to the website, owners included", async () => {
    await t.asUser(owner);
    await expect(t.db.query("select provider from public.payment_settings")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("update public.payment_settings set provider = 'cashfree'")).rejects.toThrow(/permission denied/);
    await t.asAnon();
    await expect(t.db.query("select provider from public.payment_settings")).rejects.toThrow(/permission denied/);
  });
});
