import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261123110000_plan_direct_payment.sql`: how a plan paid to Siddhesh
 * directly was paid (UPI, bank transfer…) and its reference, for invoices.
 * Owners read them (`subscription_direct_payments()`) and change them
 * (`set_subscription_direct_payment()`), recorded without the values.
 */
describe("plan direct payment details", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let asha: string;
  let paid: string;
  let gift: string;

  const snapshot = { name: { en: "Gold plan" }, lines: [{ id: "l1", services: ["career-consultation"], credits: 2 }], validity: { count: 6, unit: "months" } };
  const subscribe = async (paidBy: "outside" | "free") => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise, paid_via, paid_reference)
       values ('asha@example.com', 'Asha', $1, now(), now() + interval '180 days', 'assigned', $2, $3, $4, $5) returning id`,
      [JSON.stringify(snapshot), paidBy, paidBy === "outside" ? 2499900 : 0, paidBy === "outside" ? "upi" : null, paidBy === "outside" ? "412345678901" : null],
    );
    return rows[0]!.id;
  };
  const lookup = "select id, paid_via, paid_reference from public.subscription_direct_payments($1::uuid[])";
  const set = "select public.set_subscription_direct_payment($1, $2, $3)";
  const stored = async (id: string) => {
    await t.asOwner();
    return (await t.db.query<{ paid_via: string | null; paid_reference: string | null }>("select paid_via, paid_reference from public.client_subscriptions where id = $1", [id])).rows[0];
  };
  const events = async (id: string) => {
    await t.asOwner();
    return (await t.db.query<{ kind: string; note: string | null; by_name: string | null }>("select kind, note, by_name from public.subscription_events where subscription_id = $1 order by id", [id])).rows;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    asha = await t.createUser("asha@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', '', false)");
    paid = await subscribe("outside");
    gift = await subscribe("free");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("keeps only the known methods, a reference of 1-100 characters, and only on plans paid directly", async () => {
    await t.asOwner();
    await expect(t.db.query("update public.client_subscriptions set paid_via = 'cheque' where id = $1", [paid])).rejects.toThrow(/check constraint/);
    await expect(t.db.query("update public.client_subscriptions set paid_reference = '' where id = $1", [paid])).rejects.toThrow(/check constraint/);
    await expect(t.db.query("update public.client_subscriptions set paid_via = 'upi' where id = $1", [gift])).rejects.toThrow(/client_subscriptions_direct_payment_outside/);
  });

  it("shows them to owners only, and never as columns", async () => {
    await t.asUser(owner);
    expect((await t.db.query(lookup, [[paid, gift]])).rows).toEqual([{ id: paid, paid_via: "upi", paid_reference: "412345678901" }]);
    await expect(t.db.query("select paid_reference from public.client_subscriptions where id = $1", [paid])).rejects.toThrow(/permission denied/);
    await t.asUser(team);
    expect((await t.db.query(lookup, [[paid]])).rows).toEqual([]);
    await t.asUser(asha);
    expect((await t.db.query(lookup, [[paid]])).rows).toEqual([]);
    await t.asAnon();
    await expect(t.db.query(lookup, [[paid]])).rejects.toThrow(/permission denied/);
  });

  it("an owner changes them, cleaned and recorded once without the values", async () => {
    await t.asUser(owner);
    await t.db.query(set, [paid, "bank_transfer", "  NEFT   N123456789 "]);
    expect(await stored(paid)).toEqual({ paid_via: "bank_transfer", paid_reference: "NEFT N123456789" });
    await t.asUser(owner);
    await t.db.query(set, [paid, "bank_transfer", "NEFT N123456789"]);
    expect(await events(paid)).toEqual([{ kind: "payment_details", note: null, by_name: "Siddhesh" }]);
    await t.asUser(owner);
    await t.db.query(set, [paid, null, " "]);
    expect(await stored(paid)).toEqual({ paid_via: null, paid_reference: null });
    await t.asUser(owner);
    await t.db.query(set, [paid, "upi", "x".repeat(150)]);
    expect((await stored(paid))?.paid_reference).toHaveLength(100);
  });

  it("refuses the team, clients, unknown methods and plans not paid directly", async () => {
    await t.asUser(team);
    await expect(t.db.query(set, [paid, "cash", "R1"])).rejects.toThrow(/not allowed/);
    await t.asUser(asha);
    await expect(t.db.query(set, [paid, "cash", "R1"])).rejects.toThrow(/not allowed/);
    await t.asUser(owner);
    await expect(t.db.query(set, [paid, "cheque", "R1"])).rejects.toThrow(/bad_method/);
    await expect(t.db.query(set, [gift, "upi", "R1"])).rejects.toThrow(/not_direct/);
    await expect(t.db.query(set, ["00000000-0000-4000-8000-000000000000", "upi", "R1"])).rejects.toThrow(/not_found/);
    await t.asAnon();
    await expect(t.db.query(set, [paid, "cash", "R1"])).rejects.toThrow(/permission denied/);
  });
});
