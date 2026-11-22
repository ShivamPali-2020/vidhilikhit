import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261123100000_direct_payment_details.sql`: how a booking paid to
 * Siddhesh directly was paid (UPI, bank transfer…) and its reference, for
 * invoices. Owners only, through `booking_direct_payments()`.
 */
describe("direct payment details", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  let paid: string;
  let online: string;

  const lookup = "select id, paid_via, paid_reference from public.booking_direct_payments($1::uuid[]) order by id";

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    client = await t.createUser("client@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('helper@example.com', false)");
    paid = await t.createBooking("client@example.com", client);
    online = await t.createBooking("walk-in@example.com");
    await t.asOwner();
    await t.db.query("update public.bookings set made_by = $2, paid_by = 'outside', paid_via = 'upi', paid_reference = '412345678901' where id = $1", [paid, owner]);
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("keeps only the known methods, a reference of 1-100 characters, and only on bookings paid directly", async () => {
    await t.asOwner();
    for (const method of ["bank_transfer", "cash", "card", "other", "upi"]) {
      await t.db.query("update public.bookings set paid_via = $2 where id = $1", [paid, method]);
    }
    await expect(t.db.query("update public.bookings set paid_via = 'cheque' where id = $1", [paid])).rejects.toThrow(/check constraint/);
    await expect(t.db.query("update public.bookings set paid_reference = '' where id = $1", [paid])).rejects.toThrow(/check constraint/);
    await expect(t.db.query("update public.bookings set paid_reference = $2 where id = $1", [paid, "x".repeat(101)])).rejects.toThrow(/check constraint/);
    await expect(t.db.query("update public.bookings set paid_via = 'upi' where id = $1", [online])).rejects.toThrow(/bookings_direct_payment_outside/);
    await expect(t.db.query("update public.bookings set paid_reference = 'R1' where id = $1", [online])).rejects.toThrow(/bookings_direct_payment_outside/);
    // Neither is required.
    await t.db.query("update public.bookings set paid_via = null, paid_reference = null where id = $1", [paid]);
    await t.db.query("update public.bookings set paid_via = 'upi', paid_reference = '412345678901' where id = $1", [paid]);
  });

  it("shows them to owners only, for bookings paid directly", async () => {
    await t.asUser(owner);
    expect((await t.db.query(lookup, [[paid, online]])).rows).toEqual([{ id: paid, paid_via: "upi", paid_reference: "412345678901" }]);
    await t.asUser(team);
    expect((await t.db.query(lookup, [[paid, online]])).rows).toEqual([]);
    await t.asUser(client);
    expect((await t.db.query(lookup, [[paid]])).rows).toEqual([]);
    await t.asAnon();
    await expect(t.db.query(lookup, [[paid]])).rejects.toThrow(/permission denied/);
  });

  it("aren't readable or writable as columns from the website, even by owners", async () => {
    await t.asUser(owner);
    await expect(t.db.query("select paid_via from public.bookings where id = $1", [paid])).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select paid_reference from public.bookings where id = $1", [paid])).rejects.toThrow(/permission denied/);
    await expect(t.db.query("update public.bookings set paid_reference = 'R2' where id = $1", [paid])).rejects.toThrow(/permission denied/);
  });
});
