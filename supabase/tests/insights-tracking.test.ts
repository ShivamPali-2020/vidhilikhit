import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JOURNEY_STEPS } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261220090000_insights_tracking.sql`: website visits (one row per visit,
 * kept 90 days; daily summaries 5 years; journeys copied onto bookings), the
 * WhatsApp ref, the money ledger (on the day money moved, owners only) and
 * payment recovery (the same consultation, reminders kept).
 */
describe("insights tracking", () => {
  let t: TestDatabase;
  let owner: string;
  let helper: string;
  let client: string;

  let ids = 0;
  /** A fresh uuid whose first 5 hex digits are `prefix` (so its ref is known). */
  const uuid = (prefix = "") => {
    ids += 1;
    const hex = prefix.padEnd(20, "0") + ids.toString(16).padStart(12, "0");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
  };

  type VisitOptions = { visitor: string; visit?: string; ref?: string; agoMinutes?: number; isNew?: boolean; source?: string; landing?: string; views?: number; steps?: number; events?: unknown[]; city?: string };
  const visit = async (options: VisitOptions) => {
    await t.asOwner();
    const id = options.visit ?? uuid();
    const { rows } = await t.db.query<{ kept: boolean }>(
      `select public.record_visit_events($1, $2, $3, now() - make_interval(mins => $4), $5, $6, null, $7, 'en', 'mobile', $8, 'Maharashtra', 'in', $9, $10, $11::jsonb) as kept`,
      [
        id,
        options.visitor,
        options.ref ?? "VL-0000",
        options.agoMinutes ?? 5,
        options.isNew ?? false,
        options.source ?? "google",
        options.landing ?? "/en/",
        options.city ?? "Pune",
        options.views ?? 1,
        options.steps ?? 0,
        JSON.stringify(options.events ?? [[0, "view", options.landing ?? "/en/"]]),
      ],
    );
    return { id, kept: rows[0]!.kept };
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    helper = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("numbers the journey's steps as the website does", async () => {
    const { rows } = await t.db.query<{ step: string; flag: number }>("select * from public.journey_steps()");
    expect(Object.fromEntries(rows.map((row) => [row.step, row.flag]))).toEqual(JOURNEY_STEPS);
  });

  describe("visits", () => {
    it("keeps one row per visit: views added up, steps and events gathered, someone else's visit ID ignored", async () => {
      const visitor = uuid();
      const first = await visit({ visitor, isNew: true, source: "instagram", steps: JOURNEY_STEPS.consultation, events: [[0, "view", "/en/"], [20, "view", "/en/services/career-consultation/"]], views: 2 });
      expect(first.kept).toBe(true);
      const more = await visit({ visitor, visit: first.id, source: "google", steps: JOURNEY_STEPS.time, events: [[90, "time", "career-consultation"]], views: 0 });
      expect(more.kept).toBe(true);
      const stranger = await visit({ visitor: uuid(), visit: first.id, steps: JOURNEY_STEPS.paid, events: [[95, "paid"]] });
      expect(stranger.kept).toBe(false);

      const { rows } = await t.db.query<{ views: number; steps: number; source: string; new_visitor: boolean; events: unknown[]; country: string; day: string }>(
        "select views, steps, source, new_visitor, events, country, day::text, public.ist_today()::text as today from public.site_visits where id = $1",
        [first.id],
      );
      expect(rows[0]).toMatchObject({ views: 2, steps: JOURNEY_STEPS.consultation | JOURNEY_STEPS.time, source: "instagram", new_visitor: true, country: "IN" });
      expect(rows[0]?.events).toEqual([[0, "view", "/en/"], [20, "view", "/en/services/career-consultation/"], [90, "time", "career-consultation"]]);
    });

    it("keeps the first 80 events of a visit, and refuses one that started over a day ago", async () => {
      const visitor = uuid();
      const events = Array.from({ length: 50 }, (_, n) => [n, "view", "/en/"]);
      const { id } = await visit({ visitor, events });
      await visit({ visitor, visit: id, events });
      const { rows } = await t.db.query<{ n: number }>("select jsonb_array_length(events) as n from public.site_visits where id = $1", [id]);
      expect(rows[0]?.n).toBe(80);
      expect((await visit({ visitor, agoMinutes: 25 * 60 })).kept).toBe(false);
      await expect(visit({ visitor, landing: "/dashboard/" })).rejects.toThrow(/landing_check/);
      await expect(visit({ visitor, ref: "VL-OOPS" })).rejects.toThrow(/ref_check/);
    });

    it("is read by nobody on the website, and written only by the backend", async () => {
      for (const who of [owner, helper, client]) {
        await t.asUser(who);
        await expect(t.db.query("select * from public.site_visits")).rejects.toThrow(/permission denied/);
        await expect(t.db.query("select * from public.site_days")).rejects.toThrow(/permission denied/);
        await expect(t.db.query("select * from public.journeys")).rejects.toThrow(/permission denied/);
        await expect(
          t.db.query("select public.record_visit_events(gen_random_uuid(), gen_random_uuid(), 'VL-0000', now(), false, 'x', null, '/en/', 'en', 'mobile', null, null, null, 1, 0, '[]')"),
        ).rejects.toThrow(/permission denied/);
      }
    });

    it("adds each day up (visitors, steps, sources, consultations looked at), then keeps days 5 years and visits 90 days", async () => {
      await t.asOwner();
      await t.db.query("delete from public.site_visits");
      const ravi = uuid();
      const meera = uuid();
      await visit({
        visitor: ravi,
        isNew: true,
        source: "instagram",
        views: 3,
        steps: JOURNEY_STEPS.consultation | JOURNEY_STEPS.book | JOURNEY_STEPS.time,
        events: [[0, "view", "/en/"], [10, "view", "/en/services/career-consultation/"], [30, "view", "/en/book/career-consultation/"], [40, "time", "career-consultation"]],
      });
      await visit({ visitor: ravi, source: "direct", views: 1, events: [[0, "view", "/en/book/status/"]] });
      await visit({ visitor: meera, views: 1, steps: JOURNEY_STEPS.tool, landing: "/hi/kundli/", city: "Nagpur", events: [[0, "view", "/hi/kundli/"]] });
      // A visit from 100 days ago (written straight in: the backend never takes one that old).
      await t.db.query(
        `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, landing)
         values (gen_random_uuid(), gen_random_uuid(), 'VL-0000', public.ist_today() - 100, now() - interval '100 days', now() - interval '100 days', '/en/')`,
      );
      await t.db.query("insert into public.site_days (day, visitors) values ((public.ist_today() - interval '6 years')::date, 9), (public.ist_today() - 3, 4)");

      await t.db.query("select public.tidy_insights()");
      const { rows } = await t.db.query<{
        visitors: number;
        new_visitors: number;
        visits: number;
        views: number;
        steps: Record<string, number>;
        sources: Record<string, number>;
        services: Record<string, number>;
        pages: Record<string, number>;
        cities: Record<string, number>;
        closed: boolean;
      }>("select * from public.site_days where day = public.ist_today()");
      expect(rows[0]).toMatchObject({ visitors: 2, new_visitors: 1, visits: 3, views: 5, closed: false });
      expect(rows[0]?.steps).toMatchObject({ consultation: 1, book: 1, time: 1, tool: 1, paid: 0, looked: 1 });
      expect(rows[0]?.sources).toEqual({ instagram: 1, direct: 1, google: 1 });
      expect(rows[0]?.services).toEqual({ "career-consultation": 1 });
      expect(rows[0]?.pages["/en/book/career-consultation/"]).toBe(1);
      expect(rows[0]?.cities).toEqual({ Pune: 2, Nagpur: 1 });

      const { rows: left } = await t.db.query<{ n: number }>("select count(*)::int as n from public.site_visits where day < public.ist_today() - 90");
      expect(left[0]?.n).toBe(0);
      const { rows: days } = await t.db.query<{ day: string; closed: boolean }>("select day::text, closed from public.site_days order by day");
      expect(days).toHaveLength(2); // the 6-year-old day went
      expect(days[0]?.closed).toBe(true); // three days ago: nothing can change it any more

      // The current Insights page reads the summaries.
      await t.asUser(helper);
      const { rows: site } = await t.db.query<{ out: { now: { visitors: number; consult: number; form: number; tool: number } } }>(
        "select public.insights_website(now() - interval '7 days', now() + interval '1 day', now() - interval '14 days', now() - interval '7 days', 'day') as out",
      );
      expect(site[0]?.out.now).toMatchObject({ visitors: 2 + 4, consult: 1, form: 1, tool: 1 });
    });
  });

  describe("journeys and the WhatsApp ref", () => {
    it("copies a booking's journey a day after it was made: visits, where the first came from, the visit it was made in", async () => {
      await t.asOwner();
      const visitor = uuid();
      const earlier = await visit({ visitor, isNew: true, source: "instagram", landing: "/en/services/", agoMinutes: 60 * 20, events: [[0, "view", "/en/services/"]] });
      const booked = await visit({ visitor, source: "google", steps: JOURNEY_STEPS.book | JOURNEY_STEPS.booked, events: [[0, "view", "/en/book/match-making/"], [200, "booked", "match-making"]] });
      const id = await t.createBooking("journey@example.com");
      await t.db.query("update public.bookings set visitor_id = $2, visit_id = $3, created_at = now() - interval '25 hours' where id = $1", [id, visitor, booked.id]);
      // Made a moment ago: not yet.
      const fresh = await t.createBooking("fresh@example.com");
      await t.db.query("update public.bookings set visitor_id = $2, visit_id = $3 where id = $1", [fresh, visitor, booked.id]);

      // The visits are a day younger than the booking here, so move them back with it.
      await t.db.query("update public.site_visits set started_at = started_at - interval '25 hours', last_at = last_at - interval '25 hours' where visitor = $1", [visitor]);
      const { rows: copied } = await t.db.query<{ n: number }>("select public.copy_journeys() as n");
      expect(copied[0]?.n).toBe(1);
      expect((await t.db.query<{ n: number }>("select public.copy_journeys() as n")).rows[0]?.n).toBe(0); // once

      const { rows } = await t.db.query<{ journey: { visits: number; first: { source: string }; visit: { id: string; source: string; events: unknown[] }; steps: number; sources: string[] } }>(
        "select journey from public.journeys where booking_id = $1",
        [id],
      );
      const journey = rows[0]!.journey;
      expect(journey.visits).toBe(2);
      expect(journey.first.source).toBe("instagram");
      expect(journey.visit).toMatchObject({ id: booked.id, source: "google" });
      expect(journey.steps & JOURNEY_STEPS.booked).toBeTruthy();
      expect(journey.sources.sort()).toEqual(["google", "instagram"]);
      expect(earlier.kept).toBe(true);
    });

    it("finds the visit behind a WhatsApp ref (the one that tapped WhatsApp first), for owners and the team only", async () => {
      await t.asOwner();
      const tapped = uuid("abcde");
      const plain = uuid("abcde");
      await visit({ visitor: tapped, ref: "VL-NFEY", source: "instagram", steps: JOURNEY_STEPS.whatsapp, agoMinutes: 30, events: [[0, "view", "/en/"], [9, "whatsapp", "/en/"]] });
      await visit({ visitor: plain, ref: "VL-NFEY", source: "google", agoMinutes: 1 });

      await t.asUser(helper);
      const { rows } = await t.db.query<{ out: { visitor: string; source: string; whatsapp: boolean; visits: number } | null }>("select public.website_ref(' vl-nfey ') as out");
      expect(rows[0]?.out).toMatchObject({ visitor: tapped, source: "instagram", whatsapp: true, visits: 1 });
      expect((await t.db.query<{ out: unknown }>("select public.website_ref('VL-ZZZZ') as out")).rows[0]?.out).toBeNull();
      expect((await t.db.query<{ out: unknown }>("select public.website_ref('hello') as out")).rows[0]?.out).toBeNull();

      await t.asUser(client);
      await expect(t.db.query("select public.website_ref('VL-NFEY')")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select public.visit_by_ref('VL-NFEY')")).rejects.toThrow(/permission denied/);
    });
  });

  describe("the money ledger", () => {
    it("has every rupee on the day it moved: charges, direct payments, plans, refunds (by hand on the day sent)", async () => {
      await t.asOwner();
      const online = await t.createBooking("ledger@example.com");
      await t.db.query("update public.bookings set status = 'confirmed', created_at = now() - interval '10 days', offer_label = 'Diwali', offer_discount_paise = 20000 where id = $1", [online]);
      const { rows: paid } = await t.db.query<{ id: string }>(
        "insert into public.payments (booking_id, provider, provider_order_id, amount_paise, status, method, captured_at) values ($1, 'phonepe', 'ledger_1', 199900, 'captured', 'upi', now() - interval '3 days') returning id",
        [online],
      );
      const direct = await t.createBooking("ledger@example.com");
      await t.db.query("update public.bookings set status = 'completed', paid_by = 'outside', paid_via = 'cash', amount_paise = 150000, made_by = $2 where id = $1", [direct, owner]);
      const { rows: plans } = await t.db.query<{ id: string }>(
        `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
         values ('ledger@example.com', 'Ledger', '{"name":{"en":"Gold"},"lines":[]}', now(), now() + interval '90 days', 'purchased', 'online', 500000) returning id`,
      );
      await t.db.query(
        `insert into public.plan_orders (snapshot, email, starts_at, ends_at, amount_paise, provider, provider_order_id, status, subscription_id)
         values ('{"name":{"en":"Gold"}}', 'ledger@example.com', now(), now() + interval '90 days', 500000, 'cashfree', 'plan_ledger_1', 'paid', $1)`,
        [plans[0]!.id],
      );
      // Refunds: one by the gateway, one sent by hand two days ago, one still owed and one the gateway gave up on (neither moved money).
      await t.db.query("insert into public.refunds (payment_id, booking_id, amount_paise, status, reason) values ($1, $2, 50000, 'processed', 'owner_refund')", [paid[0]!.id, online]);
      await t.db.query(
        "insert into public.refunds (subscription_id, amount_paise, status, reason, by_hand, via, refunded_on) values ($1, 100000, 'processed', 'plan_refund', true, 'upi', public.ist_today() - 2)",
        [plans[0]!.id],
      );
      await t.db.query("insert into public.refunds (payment_id, booking_id, amount_paise, status, reason, by_hand) values ($1, $2, 10000, 'owed', 'owner_refund', true)", [paid[0]!.id, online]);
      await t.db.query("insert into public.refunds (payment_id, booking_id, amount_paise, status, reason) values ($1, $2, 7000, 'failed', 'owner_refund')", [paid[0]!.id, online]);

      const { rows } = await t.db.query<{ kind: string; way: string; days_ago: number; paise: string; gateway: string | null; method: string | null; plan_name: string | null }>(
        "select kind, way, public.ist_today() - day as days_ago, paise, gateway, method, plan_name from public.money_ledger where email = 'ledger@example.com' order by at",
      );
      expect(rows.map((row) => [row.kind, row.way, row.days_ago, Number(row.paise), row.gateway, row.method])).toEqual([
        ["booking", "online", 3, 199900, "phonepe", "upi"],
        ["refund", "by_hand", 2, -100000, null, "upi"],
        ["booking", "direct", 0, 150000, null, "cash"],
        ["plan", "online", 0, 500000, "cashfree", null],
        ["refund", "gateway", 0, -50000, "phonepe", null],
      ]);

      await t.asUser(owner);
      const period = "now() - interval '30 days', now() + interval '1 day'";
      const { rows: page } = await t.db.query<{ out: { total: number; paise: number; rows: { kind: string; staff: boolean; offer: string | null }[] } }>(
        `select public.insights_ledger(${period}, 'all', 50, 0) as out`,
      );
      expect(page[0]?.out.total).toBe(5);
      expect(Number(page[0]?.out.paise)).toBe(199900 + 150000 + 500000 - 50000 - 100000);
      expect(page[0]?.out.rows.find((row) => row.kind === "booking" && row.offer === "Diwali")).toBeTruthy();
      const { rows: refundsOnly } = await t.db.query<{ out: { total: number } }>(`select public.insights_ledger(${period}, 'refund', 50, 0) as out`);
      expect(refundsOnly[0]?.out.total).toBe(2);
      // The current Money tab adds the same rows up.
      const { rows: money } = await t.db.query<{ out: { now: { online: number; direct: number; plans: number; refunds: number } } }>(
        `select public.insights_money(${period}, now() - interval '60 days', now() - interval '30 days', 'week') as out`,
      );
      expect(money[0]?.out.now).toMatchObject({ online: 199900, direct: 150000, plans: 500000, refunds: 150000 });
      await expect(t.db.query(`select public.insights_money_total(${period})`)).rejects.toThrow(/permission denied/);

      await t.asUser(helper);
      await expect(t.db.query(`select public.insights_ledger(${period}, 'all', 50, 0)`)).rejects.toThrow(/owners only/);
      await expect(t.db.query("select * from public.money_ledger")).rejects.toThrow(/permission denied/);
      await t.asUser(client);
      await expect(t.db.query("select * from public.money_ledger")).rejects.toThrow(/permission denied/);
    });
  });

  describe("payment recovery", () => {
    const tried = async (email: string, service: string) => {
      const id = await t.createBooking(email);
      await t.db.query("update public.bookings set status = 'expired', service_slug = $2, created_at = now() - interval '3 hours' where id = $1", [id, service]);
      await t.db.query(
        "insert into public.payment_failures (kind, booking_id, email, provider, attempt, category, at) values ('error', $1, $2, 'phonepe', $3, 'declined', now() - interval '2 hours')",
        [id, email, `try-${id}`],
      );
      return id;
    };

    it("counts it recovered only when they booked the same consultation; something else is its own outcome", async () => {
      await t.asOwner();
      const same = await tried("same@example.com", "match-making");
      const again = await t.createBooking("same@example.com");
      await t.db.query("update public.bookings set status = 'confirmed' where id = $1", [again]);
      const other = await tried("other@example.com", "career-consultation");
      const something = await t.createBooking("other@example.com");
      await t.db.query("update public.bookings set status = 'awaiting_approval' where id = $1", [something]);
      const lost = await tried("lost@example.com", "match-making");

      const outcome = async (id: string) => (await t.db.query<{ out: string }>("select public.payment_outcome($1, null) as out", [id])).rows[0]?.out;
      expect(await outcome(same)).toBe("recovered");
      expect(await outcome(other)).toBe("other");
      expect(await outcome(lost)).toBe("lost");

      await t.asUser(helper);
      const { rows } = await t.db.query<{ out: { outcomes: Record<string, number> } }>(
        "select public.insights_payments(now() - interval '1 day', now() + interval '1 day', now() - interval '2 days', now() - interval '1 day', 'day') as out",
      );
      expect(rows[0]?.out.outcomes).toMatchObject({ recovered: 1, other: 1, lost: 1 });
      const { rows: list } = await t.db.query<{ out: { total: number; rows: { email: string; outcome: string }[] } }>(
        "select public.insights_payment_problems(now() - interval '1 day', now() + interval '1 day', 'other', 20, 0) as out",
      );
      expect(list[0]?.out.rows.map((row) => row.email)).toEqual(["other@example.com"]);
    });

    it("keeps the team's reminders with who and when, and skips the automatic email after one", async () => {
      await t.asOwner();
      const emailed = await tried("emailed@example.com", "match-making");
      const chatted = await tried("chatted@example.com", "match-making");
      // The backend notes an email reminder sent from the dashboard.
      await t.db.query("insert into public.payment_reminders (booking_id, kind, by_user, by_name) values ($1, 'email', $2, 'Siddhesh')", [emailed, owner]);

      await t.asUser(helper);
      const { rows: noted } = await t.db.query<{ at: string }>("select public.note_payment_whatsapp($1, null) as at", [chatted]);
      expect(noted[0]?.at).toBeTruthy();
      await expect(t.db.query("select public.note_payment_whatsapp(null, null)")).rejects.toThrow(/one of booking or order/);
      await expect(t.db.query("select * from public.payment_reminders")).rejects.toThrow(/permission denied/);

      const { rows } = await t.db.query<{ out: { rows: { bookingId: string; reminders: { kind: string; by: string }[] }[] } }>(
        "select public.insights_payment_problems(now() - interval '1 day', now() + interval '1 day', 'all', 50, 0) as out",
      );
      const byId = new Map(rows[0]!.out.rows.map((row) => [row.bookingId, row.reminders]));
      expect(byId.get(emailed)).toEqual([expect.objectContaining({ kind: "email", by: "Siddhesh" })]);
      expect(byId.get(chatted)).toEqual([expect.objectContaining({ kind: "whatsapp", by: "Helper" })]);

      await t.asOwner();
      const { rows: claimed } = await t.db.query<{ booking_id: string }>("select * from public.claim_payment_followups()");
      const claimedIds = claimed.map((row) => row.booking_id);
      expect(claimedIds).toContain(chatted);
      expect(claimedIds).not.toContain(emailed);

      await t.asUser(client);
      await expect(t.db.query("select public.note_payment_whatsapp($1, null)", [chatted])).rejects.toThrow(/not allowed/);
    });
  });
});
