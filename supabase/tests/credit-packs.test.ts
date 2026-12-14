import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261216090000_credit_packs.sql`: credits given without a plan are a
 * client's subscription of kind 'credits' (never naming a plan), readable
 * like the rest, marked on the dashboard's list, and spent by bookings
 * through the same credit check.
 */
describe("credit packs", () => {
  let t: TestDatabase;
  let owner: string;
  let asha: string;

  const snapshot = { name: { en: "Session credits" }, lines: [{ id: "l1", services: ["career-consultation"], credits: 1 }], validity: { count: 30, unit: "days" } };

  const pack = async (extra: { kind?: string; planId?: string | null } = {}) => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.client_subscriptions (email, contact_name, plan_id, kind, snapshot, starts_at, ends_at, source, paid_by)
       values ('asha@example.com', 'Asha', $1, $2, $3, now() - interval '1 day', now() + interval '29 days', 'assigned', 'free') returning id`,
      [extra.planId ?? null, extra.kind ?? "credits", JSON.stringify(snapshot)],
    );
    return rows[0]!.id;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    asha = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("existing subscriptions are plans; a pack is 'credits' and never names a plan", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":"Gold"}', 100000, 6, 'months', $1) returning id`,
      [JSON.stringify(snapshot.lines)],
    );
    const plan = rows[0]!.id;
    const id = await pack({ kind: "plan", planId: plan });
    expect((await t.db.query<{ kind: string }>("select kind from public.client_subscriptions where id = $1", [id])).rows[0]?.kind).toBe("plan");
    await expect(pack({ planId: plan })).rejects.toThrow(/client_subscriptions_credits_no_plan/);
    await expect(pack({ kind: "gift" })).rejects.toThrow(/check/);
  });

  it("the client reads their pack's kind, and the list marks it", async () => {
    const id = await pack();
    await t.asUser(asha);
    expect((await t.db.query<{ kind: string }>("select kind from public.client_subscriptions where id = $1", [id])).rows).toEqual([{ kind: "credits" }]);
    await t.asUser(owner);
    const listed = (await t.db.query<{ id: string; kind: string; plan_name: string }>("select id, kind, plan_name from public.dashboard_subscriptions('active')")).rows;
    expect(listed).toContainEqual({ id, kind: "credits", plan_name: "Session credits" });
  });

  it("a booking spends a pack's credit through the same check", async () => {
    const id = await pack();
    const book = (hours: number) =>
      t.db.query(
        `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, status, amount_paise, paid_by, subscription_id, subscription_line)
         values ('career-consultation', now() + make_interval(days => 3, hours => $1), now() + make_interval(days => 3, hours => $1, mins => 30), 'Asha', 'asha@example.com', 'awaiting_approval', 0, 'subscription', $2, 'l1')`,
        [hours, id],
      );
    await t.asOwner();
    await book(1);
    await expect(book(2)).rejects.toThrow(/plan_used_up/);
  });
});
