import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261225090000_insights_command_centre.sql`: Insights Step 2's numbers.
 * The team's test bookings are left out (and counted apart), Pulse with its
 * goal, pace and best-ever badges, Needs attention, interested but didn't
 * book, and the lists behind every number (money for owners only).
 */

type Setup = { t: TestDatabase; owner: string; helper: string; client: string };

const setUp = async (): Promise<Setup> => {
  const t = await createTestDatabase();
  const owner = await t.createUser("siddhesh@example.com");
  const helper = await t.createUser("helper@example.com");
  const client = await t.createUser("asha@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  return { t, owner, helper, client };
};

let hour = 0;
let ids = 0;
const uuid = () => {
  ids += 1;
  return `00000000-0000-4000-8000-${ids.toString(16).padStart(12, "0")}`;
};

type BookingOptions = { status?: string; created?: string; starts?: string; madeBy?: string | null; paidBy?: string; amount?: number; source?: string | null; visitor?: string | null; expires?: string | null };

/** A booking; `created`, `starts` and `expires` are SQL expressions (default: made a day ago, starting in three days at its own hour). */
const booking = async (t: TestDatabase, email: string, options: BookingOptions = {}) => {
  await t.asOwner();
  hour += 1;
  const starts = options.starts ?? `now() + make_interval(days => 3, hours => ${hour})`;
  const { rows } = await t.db.query<{ id: string }>(
    `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, made_by, paid_by, source, visitor_id, hold_expires_at)
     values ('career-consultation', ${starts}, ${starts} + interval '30 minutes', 'Asha', $1, $2, $3::public.booking_status,
             ${options.created ?? "now() - interval '1 day'"}, $4, $5, $6, $7, ${options.expires ?? "null"})
     returning id`,
    [email, options.amount ?? 150000, options.status ?? "confirmed", options.madeBy ?? null, options.paidBy ?? "online", options.source ?? null, options.visitor ?? null],
  );
  return rows[0]!.id;
};

/** Money in for a booking (the ledger's online charge), `at` an SQL timestamp. */
const paid = async (t: TestDatabase, bookingId: string, paise: number, at = "now() - interval '1 day'") => {
  await t.asOwner();
  ids += 1;
  await t.db.query(`insert into public.payments (booking_id, provider, provider_order_id, amount_paise, status, method, captured_at) values ($1, 'phonepe', $2, $3, 'captured', 'upi', ${at})`, [
    bookingId,
    `order_${ids}`,
    paise,
  ]);
};

/** A website visit (written straight in, as the backend would), `ago` in minutes. */
const visit = async (t: TestDatabase, options: { visitor: string; ago?: number; steps?: number; events?: unknown[]; person?: string; source?: string }) => {
  await t.asOwner();
  const id = uuid();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, landing, steps, events)
     values ($1, $2, 'VL-0000', (now() - make_interval(mins => $3)) at time zone 'Asia/Kolkata', now() - make_interval(mins => $3), now() - make_interval(mins => $3) + interval '5 minutes',
             $4, '/en/', $5, $6::jsonb)`,
    [id, options.visitor, options.ago ?? 60, options.source ?? "google", options.steps ?? 0, JSON.stringify(options.events ?? [])],
  );
  if (options.person) await t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [id, options.person]);
  return id;
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";

const call = async <T>(t: TestDatabase, user: string, sql: string, params: unknown[] = []): Promise<T> => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: T }>(sql, params);
  return rows[0]!.out;
};

type Pulse = {
  owner: boolean;
  exact: boolean;
  now: { visitors: number; signedIn: number | null; bookings: number; fromVisits: number; sessions: number; money: number | null };
  before: { bookings: number };
  series: { bucket: string; bookings: number; money: number | null }[];
  tests: number;
  pace: { received: number; waiting: number; expected: number | null; daysLeft: number; goal: number | null; total: number } | null;
  best: { bookings: boolean; money: boolean | null; visitorsDay: { day: string; visitors: number } | null };
};

describe("Pulse", () => {
  let s: Setup;
  beforeAll(async () => {
    s = await setUp();
    const { t, owner } = s;
    const visitor = uuid();
    // Real clients: two bookings that went through (one from a website visit), one session held, money in.
    const one = await booking(t, "ravi@example.com", { visitor });
    await paid(t, one, 150000);
    await booking(t, "meera@example.com", { madeBy: owner, paidBy: "outside", amount: 200000 });
    await booking(t, "kiran@example.com", { status: "completed", starts: "now() - interval '5 days'", created: "now() - interval '10 days'" });
    // A request declined doesn't count; a time chosen but never paid for doesn't either.
    await booking(t, "nisha@example.com", { status: "declined" });
    await booking(t, "nisha@example.com", { status: "held" });
    // The team's own tests: left out of bookings, sessions and money, counted apart.
    const test = await booking(t, "helper@example.com");
    await paid(t, test, 100);
    await booking(t, "siddhesh@example.com", { status: "completed", starts: "now() - interval '4 days'", created: "now() - interval '9 days'" });
    // Visits: one visitor twice, another once and signed in.
    await visit(t, { visitor, ago: 120 });
    await visit(t, { visitor, ago: 60 });
    await visit(t, { visitor: uuid(), ago: 30, person: s.client });
    // The period before: one booking.
    await booking(t, "old@example.com", { created: "now() - interval '45 days'", starts: "now() - interval '44 days'", status: "completed" });
  }, 60_000);
  afterAll(async () => {
    await s.t.db.close();
  });

  it("counts real clients only: bookings that went through, from website visits, sessions held; the team's tests apart", async () => {
    const pulse = await call<Pulse>(s.t, s.owner, `select public.insights_pulse(${PERIOD}, 'day') as out`);
    expect(pulse.now).toMatchObject({ bookings: 3, fromVisits: 1, sessions: 1 });
    expect(pulse.tests).toBe(2);
    expect(pulse.before.bookings).toBe(1);
  });

  it("counts each visitor once while the visits are kept, and signed-in clients by account", async () => {
    const pulse = await call<Pulse>(s.t, s.owner, `select public.insights_pulse(${PERIOD}, 'day') as out`);
    expect(pulse.exact).toBe(true);
    expect(pulse.now).toMatchObject({ visitors: 2, signedIn: 1 });
  });

  it("adds up the money that came in, without the team's tests, for owners only", async () => {
    const pulse = await call<Pulse>(s.t, s.owner, `select public.insights_pulse(${PERIOD}, 'day') as out`);
    expect(pulse.owner).toBe(true);
    expect(pulse.now.money).toBe(350000);
    expect(pulse.series.reduce((sum, row) => sum + (row.money ?? 0), 0)).toBe(350000);
    const team = await call<Pulse>(s.t, s.helper, `select public.insights_pulse(${PERIOD}, 'day') as out`);
    expect(team.owner).toBe(false);
    expect(team.now.money).toBeNull();
    expect(team.series.every((row) => row.money === null)).toBe(true);
    expect(team.now.bookings).toBe(3);
    expect(team.pace).toBeNull();
  });

  it("refuses clients", async () => {
    await expect(call(s.t, s.client, `select public.insights_pulse(${PERIOD}, 'day') as out`)).rejects.toThrow(/not allowed/);
  });

  it("falls back to the daily totals when a period goes back before the visits kept", async () => {
    await s.t.asOwner();
    const long = "now() - interval '200 days', now(), now() - interval '400 days', now() - interval '200 days'";
    const pulse = await call<Pulse>(s.t, s.owner, `select public.insights_pulse(${long}, 'month') as out`);
    expect(pulse.exact).toBe(false);
    expect(pulse.now.signedIn).toBeNull();
  });
});

describe("the monthly goal and On pace for", () => {
  let s: Setup;
  beforeAll(async () => {
    s = await setUp();
  }, 60_000);
  afterAll(async () => {
    await s.t.db.close();
  });

  it("lets owners set a goal from this month on, kept until changed, and clear it", async () => {
    const { t, owner, helper } = s;
    await expect(call(t, helper, "select public.set_money_goal(6000000) as out")).rejects.toThrow(/owners only/);
    await expect(call(t, owner, "select public.set_money_goal(5) as out")).rejects.toThrow(/bad goal/);
    expect(await call(t, owner, "select public.set_money_goal(6000000) as out")).toBe(6000000);
    await t.asOwner();
    // Set earlier for an older month: this month's goal is the latest on or before it.
    await t.db.query("insert into public.money_goals (month, paise) values (date_trunc('month', public.ist_today() - 70)::date, 1000000)");
    const { rows } = await t.db.query<{ now: number; later: number; before: number }>(
      "select public.money_goal_for(public.ist_today()) as now, public.money_goal_for(public.ist_today() + 60) as later, public.money_goal_for(public.ist_today() - 40) as before",
    );
    expect(rows[0]).toEqual({ now: 6000000, later: 6000000, before: 1000000 });
    expect(await call(t, owner, "select public.set_money_goal(null) as out")).toBeNull();
    await t.asOwner();
    const { rows: cleared } = await t.db.query<{ goal: number | null }>("select public.money_goal_for(public.ist_today()) as goal");
    expect(cleared[0]!.goal).toBeNull();
    // Nobody reads or writes the table directly.
    await t.asUser(owner);
    await expect(t.db.query("select * from public.money_goals")).rejects.toThrow(/permission denied/);
  });

  it("adds money in so far, payment links waiting and (once there are 8 weeks) the usual for the days left", async () => {
    const { t, owner } = s;
    const pace = async () => {
      await t.asOwner();
      const { rows } = await t.db.query<{ out: NonNullable<Pulse["pace"]> }>("select public.insights_pace() as out");
      return rows[0]!.out;
    };
    expect(await call(t, owner, "select public.set_money_goal(9000000) as out")).toBe(9000000);
    const now = await booking(t, "ravi@example.com");
    await paid(t, now, 300000, "now() - interval '1 second'");
    await booking(t, "link@example.com", { status: "held", madeBy: owner, amount: 250000, expires: "now() + interval '2 days'" });
    await booking(t, "gone@example.com", { status: "held", madeBy: owner, amount: 999900, expires: "now() - interval '1 hour'" });
    let parts = await pace();
    expect(parts).toMatchObject({ received: 300000, waiting: 250000, expected: null, goal: 9000000, total: 550000 });
    // The helpers behind Pulse aren't for anyone to call.
    await expect(call(t, owner, "select public.insights_pace() as out")).rejects.toThrow(/permission denied/);

    // Money 50 days ago alone isn't 8 weeks of history yet.
    const old = await booking(t, "old@example.com", { created: "now() - interval '60 days'" });
    await paid(t, old, 3136000, "now() - interval '50 days'");
    expect((await pace()).expected).toBeNull();
    // Once the ledger goes back past 8 weeks: ₹560 a day on average over the last 56 (₹31,360) → that much a day for the days left.
    const older = await booking(t, "older@example.com", { created: "now() - interval '80 days'" });
    await paid(t, older, 100000, "now() - interval '70 days'");
    parts = await pace();
    expect(parts.expected).toBe(56000 * parts.daysLeft);
    expect(parts.total).toBe(300000 + 250000 + 56000 * parts.daysLeft);
  });

  it("shows the pace only to owners, and only for this month", async () => {
    const { t, owner } = s;
    const thisMonth = "public.ist_start(date_trunc('month', public.ist_today())::date), now(), public.ist_start((date_trunc('month', public.ist_today()) - interval '1 month')::date), now() - interval '1 month'";
    const pulse = await call<Pulse>(t, owner, `select public.insights_pulse(${thisMonth}, 'day') as out`);
    expect(pulse.pace?.goal).toBe(9000000);
    const other = await call<Pulse>(t, owner, `select public.insights_pulse(${PERIOD}, 'day') as out`);
    expect(other.pace).toBeNull();
  });
});

describe("best ever", () => {
  let s: Setup;
  const lastMonth = "public.ist_start((date_trunc('month', public.ist_today()) - interval '1 month')::date)";
  const monthsAgo = (months: number) => `public.ist_start((date_trunc('month', public.ist_today()) - interval '${months} month')::date) + interval '2 days'`;
  beforeAll(async () => {
    s = await setUp();
  }, 60_000);
  afterAll(async () => {
    await s.t.db.close();
  });

  it("marks a month whose bookings beat every earlier month (after two months, at least 3)", async () => {
    const { t, owner } = s;
    for (let n = 0; n < 2; n += 1) await booking(t, `a${n}@example.com`, { created: monthsAgo(3) });
    for (let n = 0; n < 3; n += 1) await booking(t, `b${n}@example.com`, { created: monthsAgo(2) });
    for (let n = 0; n < 4; n += 1) await booking(t, `c${n}@example.com`, { created: monthsAgo(1) });
    // The team's tests don't make a record.
    for (let n = 0; n < 5; n += 1) await booking(t, "helper@example.com", { created: monthsAgo(2) });
    const period = `${lastMonth}, public.ist_start(date_trunc('month', public.ist_today())::date), ${monthsAgo(2)} - interval '2 days', ${lastMonth}`;
    const pulse = await call<Pulse>(t, owner, `select public.insights_pulse(${period}, 'day') as out`);
    expect(pulse.now.bookings).toBe(4);
    expect(pulse.best.bookings).toBe(true);
  });

  it("doesn't for a stretch that isn't a calendar month, or a month no better than before", async () => {
    const { t, owner } = s;
    const notMonth = `${lastMonth} + interval '1 day', public.ist_start(date_trunc('month', public.ist_today())::date), ${lastMonth} - interval '29 days', ${lastMonth} + interval '1 day'`;
    expect((await call<Pulse>(t, owner, `select public.insights_pulse(${notMonth}, 'day') as out`)).best.bookings).toBe(false);
    const twoAgo = `${monthsAgo(2)} - interval '2 days', ${lastMonth}, ${monthsAgo(3)} - interval '2 days', ${monthsAgo(2)} - interval '2 days'`;
    expect((await call<Pulse>(t, owner, `select public.insights_pulse(${twoAgo}, 'day') as out`)).best.bookings).toBe(false);
  });

  it("marks the busiest day of visitors ever, once there are two weeks to compare", async () => {
    const { t, owner } = s;
    await t.asOwner();
    await t.db.query("insert into public.site_days (day, visitors) select public.ist_today() - 40 + n, 12 from generate_series(0, 20) n");
    await t.db.query("insert into public.site_days (day, visitors) values (public.ist_today() - 3, 30) on conflict (day) do update set visitors = 30");
    const pulse = await call<Pulse>(t, owner, `select public.insights_pulse(${PERIOD}, 'day') as out`);
    expect(pulse.best.visitorsDay?.visitors).toBe(30);
  });
});

describe("Needs attention, and interested but didn't book", () => {
  let s: Setup;
  type Attention = { owner: boolean; items: { key: string; kind: string; value: number; usual?: number; hours?: number; source?: string }[] };
  const items = async (user: string) => (await call<Attention>(s.t, user, "select public.insights_attention() as out")).items;

  beforeAll(async () => {
    s = await setUp();
  }, 60_000);
  afterAll(async () => {
    await s.t.db.close();
  });

  it("has nothing when all is well", async () => {
    expect(await items(s.owner)).toEqual([]);
  });

  it("lists requests waiting over a day with the oldest's hours, and refunds owed for owners only", async () => {
    const { t, owner, helper } = s;
    await booking(t, "wait@example.com", { status: "awaiting_approval", created: "now() - interval '31 hours'" });
    await booking(t, "fresh@example.com", { status: "awaiting_approval", created: "now() - interval '2 hours'" });
    const refunded = await booking(t, "refund@example.com", { status: "cancelled" });
    await paid(t, refunded, 150000);
    await t.db.query(
      "insert into public.refunds (payment_id, booking_id, amount_paise, status, reason, by_hand) select id, booking_id, 150000, 'owed', 'owner_refund', true from public.payments where booking_id = $1",
      [refunded],
    );
    expect(await items(owner)).toEqual([
      { key: "requests", kind: "todo", value: 1, hours: 31 },
      { key: "refunds", kind: "todo", value: 1 },
    ]);
    expect((await items(helper)).map((item) => item.key)).toEqual(["requests"]);
  });

  it("lists signed-in clients who reached a booking page and haven't booked since, with how far and which consultation", async () => {
    const { t, owner, client } = s;
    const reached = await visit(t, {
      visitor: uuid(),
      ago: 90,
      person: client,
      steps: 4 | 8,
      events: [[0, "view", "/en/services/career-consultation/"], [30, "view", "/en/book/career-consultation/"], [60, "time", "career-consultation"]],
    });
    // Only looked around: not interested yet.
    const other = await t.createUser("looker@example.com");
    await visit(t, { visitor: uuid(), ago: 60, person: other, steps: 2 });
    const rows = await call<{ total: number; rows: { id: string; visit: string; steps: number; service: string; email: string }[] }>(
      t,
      owner,
      "select public.insights_rows('interested', now() - interval '7 days', now()) as out",
    );
    expect(rows.total).toBe(1);
    expect(rows.rows[0]).toMatchObject({ id: client, visit: reached, steps: 12, service: "career-consultation", email: "asha@example.com" });
    expect((await items(owner)).find((item) => item.key === "interested")).toEqual({ key: "interested", kind: "todo", value: 1 });

    // Once they book, they leave the list.
    await booking(t, "asha@example.com", { created: "now() - interval '10 minutes'" });
    const after = await call<{ total: number }>(t, owner, "select public.insights_rows('interested', now() - interval '7 days', now()) as out");
    expect(after.total).toBe(0);
  });

  it("warns about payment failures well above the usual week (3 or more), but not the team's", async () => {
    const { t, owner } = s;
    const target = await booking(t, "pay@example.com", { status: "expired" });
    const fail = async (email: string, ago: string, n: number) => {
      await t.asOwner();
      for (let at = 0; at < n; at += 1) {
        ids += 1;
        await t.db.query(
          `insert into public.payment_failures (kind, booking_id, email, provider, attempt, category, at) values ('error', $1, $2, 'phonepe', $3, 'declined', now() - $4::interval)`,
          [target, email, `try_${ids}`, ago],
        );
      }
    };
    await fail("helper@example.com", "1 day", 5);
    await fail("pay@example.com", "1 day", 2);
    expect((await items(owner)).some((item) => item.key === "failures")).toBe(false);
    await fail("pay@example.com", "2 days", 1);
    expect((await items(owner)).find((item) => item.key === "failures")).toEqual({ key: "failures", kind: "warning", value: 3, usual: 0 });
    // A usual of 2 a week: 3 is no longer twice the usual.
    for (let week = 1; week <= 8; week += 1) await fail("pay@example.com", `${week * 7 + 2} days`, 2);
    expect((await items(owner)).some((item) => item.key === "failures")).toBe(false);
  });

  it("warns when a source that brought bookings has brought none for two weeks", async () => {
    const { t, owner } = s;
    for (let n = 0; n < 3; n += 1) await booking(t, `insta${n}@example.com`, { source: "instagram", created: `now() - interval '${20 + n * 7} days'` });
    await booking(t, "g@example.com", { source: "google", created: "now() - interval '30 days'" });
    expect((await items(owner)).find((item) => item.key === "source")).toEqual({ key: "source", kind: "warning", value: 14, source: "instagram", usual: 3 });
    await booking(t, "insta9@example.com", { source: "instagram", created: "now() - interval '3 days'" });
    expect((await items(owner)).some((item) => item.key === "source")).toBe(false);
  });
});

describe("the lists behind the numbers", () => {
  let s: Setup;
  type Rows = { total: number; paise?: number; visitors?: number; rows: Record<string, unknown>[] };
  beforeAll(async () => {
    s = await setUp();
    const { t } = s;
    const one = await booking(t, "ravi@example.com", { amount: 210000 });
    await paid(t, one, 210000);
    const test = await booking(t, "helper@example.com", { amount: 100 });
    await paid(t, test, 100);
    await visit(t, { visitor: uuid(), ago: 40, person: s.client, source: "instagram" });
  }, 60_000);
  afterAll(async () => {
    await s.t.db.close();
  });

  const list = (user: string, name: string, limit = 50) => call<Rows>(s.t, user, `select public.insights_rows($1, now() - interval '30 days', now(), $2) as out`, [name, limit]);

  it("lists bookings without the team's tests, with money for owners only", async () => {
    const owner = await list(s.owner, "bookings");
    expect(owner.total).toBe(1);
    expect(owner.rows[0]).toMatchObject({ email: "ravi@example.com", paise: 210000, how: "website", service: "career-consultation" });
    const team = await list(s.helper, "bookings");
    expect(team.rows[0]).toMatchObject({ email: "ravi@example.com", paise: null });
    const tests = await list(s.owner, "tests");
    expect(tests.rows.map((row) => row.email)).toEqual(["helper@example.com"]);
  });

  it("lists the money (owners only), without the team's tests", async () => {
    const money = await list(s.owner, "money");
    expect(money).toMatchObject({ total: 1, paise: 210000 });
    await expect(list(s.helper, "money")).rejects.toThrow(/owners only/);
  });

  it("lists visits with who was signed in, and signed-in clients", async () => {
    const visits = await list(s.owner, "visits");
    expect(visits).toMatchObject({ total: 1, visitors: 1 });
    expect(visits.rows[0]).toMatchObject({ source: "instagram", person: { id: s.client, email: "asha@example.com" } });
    const people = await list(s.helper, "signedIn");
    expect(people.rows[0]).toMatchObject({ id: s.client, visits: 1 });
  });

  it("refuses unknown lists and clients, and keeps pages to at most 2,000", async () => {
    await expect(list(s.owner, "everything")).rejects.toThrow(/unknown list/);
    await expect(list(s.client, "bookings")).rejects.toThrow(/not allowed/);
    expect((await list(s.owner, "bookings", 999_999)).rows).toHaveLength(1);
  });
});
