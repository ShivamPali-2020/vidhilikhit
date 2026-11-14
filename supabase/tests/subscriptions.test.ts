import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261112100000_subscriptions.sql`: plans (owners only), clients'
 * subscriptions (the team and the client read them, not the amount), the
 * credit check on bookings, the team's changes with who and why, and the
 * dashboard's list.
 */
describe("subscriptions", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let asha: string;
  let ravi: string;
  let hour = 0;

  const lines = [
    { id: "l1", services: ["complete-birth-chart-readings"], credits: 2 },
    { id: "l2", services: ["career-consultation", "prasna-analysis"], credits: 1 },
  ];
  const snapshot = { name: { en: "Gold plan" }, lines, validity: { count: 6, unit: "months" } };

  /** A subscription for Asha (as the backend makes it): running now unless told otherwise. */
  const subscribe = async (extra: { email?: string; startsIn?: string; endsIn?: string; status?: string } = {}) => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, status, source, paid_by, amount_paise)
       values ($1, 'Asha', $2, now() + $3::interval, now() + $4::interval, $5, 'assigned', 'outside', 2499900) returning id`,
      [extra.email ?? "asha@example.com", JSON.stringify(snapshot), extra.startsIn ?? "-1 day", extra.endsIn ?? "180 days", extra.status ?? "active"],
    );
    return rows[0]!.id;
  };

  /** A credit booking (as the backend makes it); returns its id. */
  const book = async (subscription: string, line: string, service: string, extra: { email?: string; inDays?: number; status?: string } = {}) => {
    await t.asOwner();
    hour += 1;
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, status, amount_paise, paid_by, subscription_id, subscription_line)
       values ($1, now() + make_interval(days => $2, hours => $3), now() + make_interval(days => $2, hours => $3, mins => 30),
               'Asha', $4, $5, 0, 'subscription', $6, $7) returning id`,
      [service, extra.inDays ?? 3, hour, extra.email ?? "asha@example.com", extra.status ?? "awaiting_approval", subscription, line],
    );
    return rows[0]!.id;
  };

  const counts = async (subscription: string) => {
    await t.asOwner();
    return (
      await t.db.query<{ line_id: string; credits: number; adjusted: number; waiting: number; used: number }>(
        "select line_id, credits, adjusted, waiting, used from public.subscription_line_table(array[$1]::uuid[])",
        [subscription],
      )
    ).rows;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    asha = await t.createUser("asha@example.com");
    ravi = await t.createUser("ravi@example.com");
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', '', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });
  beforeEach(async () => {
    await t.asOwner();
    await t.db.exec("delete from public.bookings where subscription_id is not null; delete from public.client_subscriptions;");
  });

  describe("plans", () => {
    it("are the owners' to make, change and read", async () => {
      await t.asUser(owner);
      const { rows } = await t.db.query<{ id: string }>(
        `insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":"Gold plan"}', 2499900, 6, 'months', $1) returning id`,
        [JSON.stringify(lines)],
      );
      await t.db.query("update public.subscription_plans set shown = true where id = $1", [rows[0]!.id]);
      await t.asUser(team);
      expect((await t.db.query("select * from public.subscription_plans")).rows).toHaveLength(0);
      await expect(t.db.query(`insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":"X"}', 1, 1, 'months', '[{}]')`)).rejects.toThrow();
      await t.asUser(asha);
      expect((await t.db.query("select * from public.subscription_plans")).rows).toHaveLength(0);
    });

    it("need an English name, a validity and at least one line", async () => {
      await t.asUser(owner);
      await expect(t.db.query(`insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":" "}', 1, 6, 'months', $1)`, [JSON.stringify(lines)])).rejects.toThrow(/check constraint/);
      await expect(t.db.query(`insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":"A"}', 1, 6, 'years', $1)`, [JSON.stringify(lines)])).rejects.toThrow(/check constraint/);
      await expect(t.db.query(`insert into public.subscription_plans (name, price_paise, validity_count, validity_unit, lines) values ('{"en":"A"}', 1, 6, 'months', '[]')`)).rejects.toThrow(/check constraint/);
    });

    it("allows setting and overriding worth_paise within limit", async () => {
      await t.asUser(owner);
      const { rows } = await t.db.query<{ id: string; worth_paise: number | null }>(
        `insert into public.subscription_plans (name, price_paise, worth_paise, validity_count, validity_unit, lines) values ('{"en":"Custom Worth"}', 1999900, 2999900, 6, 'months', $1) returning id, worth_paise`,
        [JSON.stringify(lines)],
      );
      expect(rows[0]!.worth_paise).toBe(2999900);

      await t.db.query("update public.subscription_plans set worth_paise = null where id = $1", [rows[0]!.id]);
      const updated = await t.db.query<{ worth_paise: number | null }>("select worth_paise from public.subscription_plans where id = $1", [rows[0]!.id]);
      expect(updated.rows[0]!.worth_paise).toBeNull();

      await expect(t.db.query("update public.subscription_plans set worth_paise = -1 where id = $1", [rows[0]!.id])).rejects.toThrow(/check constraint/);
    });
  });

  describe("who reads a subscription", () => {
    it("the client reads their own (not the amount), the team reads every one, the owners the amount", async () => {
      const id = await subscribe();
      await subscribe({ email: "ravi@example.com" });

      await t.asUser(asha);
      const own = await t.db.query<{ email: string }>("select id, email, snapshot, ends_at from public.client_subscriptions");
      expect(own.rows.map((row) => row.email)).toEqual(["asha@example.com"]);
      await expect(t.db.query("select amount_paise from public.client_subscriptions")).rejects.toThrow(/permission denied/);
      expect((await t.db.query("select * from public.subscription_amounts(array[$1]::uuid[])", [id])).rows).toHaveLength(0);
      expect((await t.db.query("select * from public.subscription_lines(array[$1]::uuid[])", [id])).rows).toHaveLength(2);

      await t.asUser(ravi);
      expect((await t.db.query("select * from public.subscription_lines(array[$1]::uuid[])", [id])).rows).toHaveLength(0);

      await t.asUser(team);
      expect((await t.db.query("select id from public.client_subscriptions")).rows).toHaveLength(2);
      expect((await t.db.query("select * from public.subscription_amounts(array[$1]::uuid[])", [id])).rows).toHaveLength(0);

      await t.asUser(owner);
      expect((await t.db.query<{ amount_paise: number }>("select amount_paise from public.subscription_amounts(array[$1]::uuid[])", [id])).rows[0]!.amount_paise).toBe(2499900);
    });

    it("nobody signed in writes one directly", async () => {
      await t.asUser(owner);
      await expect(
        t.db.query(`insert into public.client_subscriptions (email, snapshot, starts_at, ends_at, source, paid_by) values ('x@example.com', '{"lines":[]}', now(), now() + interval '1 day', 'assigned', 'free')`),
      ).rejects.toThrow(/permission denied/);
    });
  });

  describe("booking with a credit", () => {
    it("holds a credit while waiting and confirmed, gives it back when cancelled or declined, keeps it for a no-show", async () => {
      const id = await subscribe();
      const first = await book(id, "l1", "complete-birth-chart-readings");
      await book(id, "l1", "complete-birth-chart-readings", { status: "confirmed" });
      expect((await counts(id)).find((line) => line.line_id === "l1")).toMatchObject({ credits: 2, waiting: 1, used: 1 });
      // Both credits are held: a third is refused.
      await expect(book(id, "l1", "complete-birth-chart-readings")).rejects.toThrow(/plan_used_up/);

      await t.db.query("update public.bookings set status = 'cancelled' where id = $1", [first]);
      expect((await counts(id)).find((line) => line.line_id === "l1")).toMatchObject({ waiting: 0, used: 1 });
      const again = await book(id, "l1", "complete-birth-chart-readings");
      await t.db.query("update public.bookings set status = 'no_show' where id = $1", [again]);
      expect((await counts(id)).find((line) => line.line_id === "l1")).toMatchObject({ used: 2 });
    });

    it("uses a pool line for any of its consultations", async () => {
      const id = await subscribe();
      await book(id, "l2", "prasna-analysis");
      await expect(book(id, "l2", "career-consultation")).rejects.toThrow(/plan_used_up/);
    });

    it("refuses a consultation the line doesn't cover, another client, a time outside the plan, and a cancelled plan", async () => {
      const id = await subscribe();
      await expect(book(id, "l1", "match-making")).rejects.toThrow(/plan_not_for_this/);
      await expect(book(id, "l9", "complete-birth-chart-readings")).rejects.toThrow(/plan_not_for_this/);
      await expect(book(id, "l1", "complete-birth-chart-readings", { email: "ravi@example.com" })).rejects.toThrow(/plan_not_yours/);
      await expect(book(id, "l1", "complete-birth-chart-readings", { inDays: 200 })).rejects.toThrow(/plan_outside_dates/);
      const later = await subscribe({ startsIn: "10 days", endsIn: "100 days" });
      await expect(book(later, "l1", "complete-birth-chart-readings", { inDays: 3 })).rejects.toThrow(/plan_outside_dates/);
      const cancelled = await subscribe({ status: "cancelled" });
      await expect(book(cancelled, "l1", "complete-birth-chart-readings")).rejects.toThrow(/plan_not_active/);
    });

    it("needs both the subscription and its line, and paid_by subscription", async () => {
      const id = await subscribe();
      await t.asOwner();
      await expect(
        t.db.query(
          `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, paid_by, subscription_id)
           values ('complete-birth-chart-readings', now() + interval '5 days', now() + interval '5 days 30 minutes', 'Asha', 'asha@example.com', 0, 'subscription', $1)`,
          [id],
        ),
      ).rejects.toThrow(/check constraint/);
    });
  });

  describe("the team's changes", () => {
    it("gives and takes back credits with a reason, never below what's held, recording who", async () => {
      const id = await subscribe();
      await book(id, "l1", "complete-birth-chart-readings");
      await t.asUser(team);
      await t.db.query("select public.adjust_subscription_credits($1, 'l1', 1, 'A free extra session')", [id]);
      expect((await counts(id)).find((line) => line.line_id === "l1")).toMatchObject({ credits: 2, adjusted: 1 });
      await t.asUser(team);
      await expect(t.db.query("select public.adjust_subscription_credits($1, 'l1', -3, 'Too many')", [id])).rejects.toThrow(/below_used/);
      await expect(t.db.query("select public.adjust_subscription_credits($1, 'l1', 1, '  ')", [id])).rejects.toThrow(/note_needed/);
      await expect(t.db.query("select public.adjust_subscription_credits($1, 'l7', 1, 'x')", [id])).rejects.toThrow(/no_such_line/);

      await t.asUser(owner);
      await t.db.query("select public.adjust_subscription_credits($1, 'l1', -1, 'Given by mistake')", [id]);
      const history = await t.db.query<{ kind: string; credits: number; by_name: string; note: string }>(
        "select kind, credits, by_name, note from public.subscription_events where subscription_id = $1 order by id",
        [id],
      );
      expect(history.rows).toEqual([
        { kind: "adjusted", credits: 1, by_name: "helper@example.com", note: "A free extra session" },
        { kind: "adjusted", credits: -1, by_name: "Siddhesh", note: "Given by mistake" },
      ]);

      await t.asUser(asha);
      await expect(t.db.query("select public.adjust_subscription_credits($1, 'l1', 5, 'Me')", [id])).rejects.toThrow(/not allowed/);
      expect((await t.db.query("select * from public.subscription_events")).rows).toHaveLength(0);
    });

    it("extends the validity, but never to before a session it holds", async () => {
      const id = await subscribe();
      await book(id, "l1", "complete-birth-chart-readings", { inDays: 30 });
      await t.asUser(team);
      await t.db.query("select public.extend_subscription($1, now() + interval '400 days', 'Travelling for a month')", [id]);
      await expect(t.db.query("select public.extend_subscription($1, now() + interval '10 days', 'Shorter')", [id])).rejects.toThrow(/session_after_end/);
      await t.asOwner();
      const event = await t.db.query<{ kind: string }>("select kind from public.subscription_events where subscription_id = $1", [id]);
      expect(event.rows.map((row) => row.kind)).toEqual(["extended"]);
    });

    it("lets only owners cancel a subscription", async () => {
      const id = await subscribe();
      await t.asUser(team);
      await expect(t.db.query("select public.cancel_subscription($1, 'No')", [id])).rejects.toThrow(/not allowed/);
      await t.asUser(owner);
      await t.db.query("select public.cancel_subscription($1, 'Refunded on request')", [id]);
      await t.asOwner();
      expect((await t.db.query<{ status: string }>("select status from public.client_subscriptions where id = $1", [id])).rows[0]!.status).toBe("cancelled");
    });
  });

  describe("the dashboard's list", () => {
    it("pages the active, ending and ended ones, and searches all of them, for the team only", async () => {
      await subscribe();
      await subscribe({ email: "ravi@example.com", endsIn: "10 days" });
      await subscribe({ email: "meera@example.com", startsIn: "-200 days", endsIn: "-5 days" });

      await t.asUser(team);
      const tab = async (name: string, query: string | null = null) =>
        (await t.db.query<{ email: string; total: string }>("select email, total from public.dashboard_subscriptions($1, $2)", [name, query])).rows;
      expect((await tab("active")).map((row) => row.email)).toEqual(["ravi@example.com", "asha@example.com"]);
      expect((await tab("ending")).map((row) => row.email)).toEqual(["ravi@example.com"]);
      expect((await tab("ended")).map((row) => row.email)).toEqual(["meera@example.com"]);
      expect((await tab("active", "MEERA")).map((row) => row.email)).toEqual(["meera@example.com"]);
      expect((await t.db.query("select * from public.dashboard_subscription_counts()")).rows[0]).toEqual({ active: 2, ending: 1, ended: 1 });

      await t.asUser(asha);
      expect(await tab("active")).toHaveLength(0);
    });

    it("claims each expiry notice once, in priority order, and gives it back", async () => {
      await t.asOwner();
      // Ending in 10 days, with a credit left (nudge window too): ending wins first.
      const { rows } = await t.db.query<{ id: string }>(
        `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, status, source, paid_by, amount_paise)
         values ('asha@example.com', 'Asha', $1, now() - interval '170 days', now() + interval '10 days', 'active', 'assigned', 'free', 0) returning id`,
        [JSON.stringify(snapshot)],
      );
      const id = rows[0]!;
      expect((await t.db.query<{ credits_left: number }>("select public.subscription_credits_left($1) as credits_left", [id.id])).rows[0]!.credits_left).toBe(3);
      let claimed = await t.db.query<{ notice: string }>("select notice from public.claim_subscription_notices(10)");
      expect(claimed.rows.map((row) => row.notice)).toEqual(["ending"]);
      // Not again, but the nudge is now due.
      claimed = await t.db.query<{ notice: string }>("select notice from public.claim_subscription_notices(10)");
      expect(claimed.rows.map((row) => row.notice)).toEqual(["nudge"]);
      expect((await t.db.query("select notice from public.claim_subscription_notices(10)")).rows).toHaveLength(0);
      // Giving the nudge back lets it be claimed again.
      await t.db.query("select public.release_subscription_notice($1, 'nudge')", [id.id]);
      const again = await t.db.query<{ notice: string }>("select notice from public.claim_subscription_notices(10)");
      expect(again.rows.map((row) => row.notice)).toEqual(["nudge"]);
    });

    it("the Bookings list says a booking was paid with a credit", async () => {
      const id = await subscribe();
      await book(id, "l1", "complete-birth-chart-readings");
      await t.asUser(team);
      const { rows } = await t.db.query<{ paid_by: string; subscription_id: string; subscription_line: string }>(
        "select paid_by, subscription_id, subscription_line from public.dashboard_bookings('requests')",
      );
      expect(rows.find((row) => row.subscription_id === id)).toMatchObject({ paid_by: "subscription", subscription_line: "l1" });
    });
  });
});
