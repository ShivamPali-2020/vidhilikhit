import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261217090000_credit_links.sql`: a payment link for credits is a plan
 * order of kind 'credits' with a time to pay by, never naming a plan; it can
 * be cancelled; owners (only) list a client's links still to pay, each as
 * waiting, expired or cancelled.
 */
describe("payment links for credits", () => {
  let t: TestDatabase;
  let owner: string;
  let helper: string;
  let asha: string;

  const snapshot = { name: { en: "Session credits" }, lines: [{ id: "l1", services: ["career-consultation"], credits: 2 }], validity: { count: 30, unit: "days" } };
  let orders = 0;

  /** A link for Asha, `payBy` from now (an SQL interval). */
  const link = async (payBy: string, extra: { kind?: string; status?: string; planId?: string | null; email?: string } = {}) => {
    await t.asOwner();
    orders += 1;
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.plan_orders (kind, plan_id, snapshot, email, contact_name, starts_at, ends_at, amount_paise, provider, provider_order_id, status, pay_by, made_by_name)
       values ($1, $2, $3, $4, 'Asha', now(), now() + interval '30 days', 499900, 'razorpay', $5, $6, now() + $7::interval, 'Siddhesh') returning id`,
      [extra.kind ?? "credits", extra.planId ?? null, JSON.stringify(snapshot), extra.email ?? "asha@example.com", `order_${orders}`, extra.status ?? "created", payBy],
    );
    return rows[0]!.id;
  };

  const listed = async (user: string, email = "Asha@Example.com ") => {
    await t.asUser(user);
    return (await t.db.query<{ id: string; state: string; amount_paise: number }>("select id, state, amount_paise from public.dashboard_credit_links($1)", [email])).rows;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    helper = await t.createUser("helper@example.com");
    asha = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("a link is credits with a time to pay by, never naming a plan; a plan bought online has neither", async () => {
    await link("2 days");
    await expect(link("2 days", { kind: "plan" })).rejects.toThrow(/plan_orders_link_is_credits/);
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":"Gold"}', 100000, 6, 'months', $1) returning id`,
      [JSON.stringify(snapshot.lines)],
    );
    await expect(link("2 days", { planId: rows[0]!.id })).rejects.toThrow(/plan_orders_credits_no_plan/);
    await expect(link("2 days", { status: "refunded" })).rejects.toThrow(/plan_orders_status_check/);
    const cancelled = await link("2 days", { status: "cancelled" });
    expect(cancelled).toBeTruthy();
  });

  it("owners list a client's links still to pay or recently ended, each with where it stands", async () => {
    const waiting = await link("1 day", { email: "meera@example.com" });
    const expired = await link("-2 hours", { email: "meera@example.com" });
    const cancelled = await link("3 days", { email: "meera@example.com", status: "cancelled" });
    await link("1 day", { email: "meera@example.com", status: "paid" }); // its credit pack is listed instead
    await link("-20 days", { email: "meera@example.com" }); // ended long ago
    await link("1 day", { email: "ravi@example.com" }); // someone else
    const rows = await listed(owner, " Meera@example.com");
    expect(rows.map((row) => [row.id, row.state]).sort()).toEqual(
      [
        [waiting, "waiting"],
        [expired, "expired"],
        [cancelled, "cancelled"],
      ].sort(),
    );
    expect(rows[0]?.amount_paise).toBe(499900);
  });

  it("the team, clients and visitors see none (they hold amounts), and nobody reads the table itself", async () => {
    await link("1 day");
    expect(await listed(owner)).not.toHaveLength(0);
    expect(await listed(helper)).toEqual([]);
    expect(await listed(asha)).toEqual([]);
    await t.asUser(asha);
    expect((await t.db.query("select id from public.plan_orders")).rows).toEqual([]);
    await t.asAnon();
    await expect(t.db.query("select * from public.dashboard_credit_links('asha@example.com')")).rejects.toThrow(/permission denied/);
  });
});
