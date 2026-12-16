import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261230090000_insights_clients.sql`: Insights → Clients in the command
 * centre's style. Every client is in one life stage (New, Returning,
 * Drifting, Lapsed) at the period's end and at its start; Loyal and On a plan
 * run across them; the come-back grid counts each month's new clients who
 * booked again; new clients' first bookings say where they came from; the
 * clients behind each number come from `insights_client_rows()`. The team's
 * own emails are left out of all of it, and the team sees no money.
 */

let t: TestDatabase;
let owner: string;
let helper: string;
let hour = 0;

type Stages = { new: number; returning: number; drifting: number; lapsed: number };
type Clients = {
  stages: { now: Stages; before: Stages };
  badges: { loyal: number; onPlan: number };
  series: { bucket: string; new: number; returning: number }[];
  seriesBefore: { bucket: string; clients: number }[];
  cohorts: { month: string; clients: number; back: (number | null)[] }[];
  origins: { key: string; count: number }[];
  top: { email: string; name: string; sessions: number; paise: number | null }[];
  everClients: number;
  repeatClients: number;
  daysToReturn: number | null;
};
type ClientRow = { email: string; name: string; firstAt: string; backAt: string | null; lastSeen: string; aheadAt: string | null; sessions: number; subscribed: boolean; paise: number | null };
type ClientRows = { total: number; subscribed: number; rows: ClientRow[] };

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";

/** A booking made `made` days ago for a session `starts` days from now (negative: past). */
const booking = async (email: string, made: number, starts: number, options: { status?: string; source?: string | null; madeBy?: string | null; paidBy?: string } = {}) => {
  await t.asOwner();
  hour += 1;
  const at = `now() + make_interval(days => ${starts}, hours => ${hour})`;
  await t.db.query(
    `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, made_by, paid_by, source)
     values ('career-consultation', ${at}, ${at} + interval '30 minutes', $1, $2, 150000, $3::public.booking_status, now() - make_interval(days => ${made}), $4, $5, $6)`,
    [email.split("@")[0], email, options.status ?? "completed", options.madeBy ?? null, options.paidBy ?? "outside", options.source ?? null],
  );
};

const clients = async (user: string) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: Clients }>(`select public.insights_clients(${PERIOD}, 'day') as out`);
  return rows[0]!.out;
};

const list = async (user: string, name: string, month: string | null = null, limit = 50) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: ClientRows }>(
    "select public.insights_client_rows($1, now() - interval '30 days', now() + interval '1 minute', $2::date, $3) as out",
    [name, month, limit],
  );
  return rows[0]!.out;
};

/** The first day of the India month `days` ago, as the database writes it. */
const istMonth = (days: number) => new Date(Date.now() - days * 86_400_000 + 330 * 60_000).toISOString().slice(0, 8) + "01";

/** Whether `n` months after the whole India month `month` have passed. */
const passed = (month: string, n: number) => {
  const [year, monthIndex] = month.split("-").map(Number) as [number, number];
  return Date.UTC(year, monthIndex - 1 + n + 1, 1) - 330 * 60_000 <= Date.now();
};

beforeAll(async () => {
  t = await createTestDatabase();
  owner = await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // Lapsed: last session 399 days ago.
  await booking("lapsed@example.com", 400, -399);
  // Drifting: last session 290 days ago; marked Loyal by hand.
  await booking("drifting@example.com", 300, -290);
  // Kiran: last session 245 days ago, but booked ahead (made 200 days ago, in 10 days): Returning.
  await booking("kiran@example.com", 250, -245);
  await booking("kiran@example.com", 200, 10, { status: "confirmed" });
  // Meera: first 200 days ago, back 40 days ago (160 days later), on a plan: Returning.
  await booking("meera@example.com", 200, -195);
  await booking("meera@example.com", 40, -35);
  // New this period: Neha from Instagram, Ravi booked by the team.
  await booking("neha@example.com", 5, 3, { status: "confirmed", source: "instagram", paidBy: "online" });
  await booking("ravi@example.com", 10, 4, { status: "confirmed", madeBy: owner });
  // Not clients: the team's own test, and a declined request.
  await booking("helper@example.com", 3, 6, { status: "confirmed", source: "direct" });
  await booking("declined@example.com", 3, 7, { status: "declined", source: "direct" });

  await t.asOwner();
  await t.db.query("insert into public.client_loyalty (email, loyal) values ('drifting@example.com', true), ('helper@example.com', true)");
  for (const email of ["meera@example.com", "helper@example.com"]) {
    await t.db.query(
      `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
       values ($1, 'Plan', '{"name":{"en":"Gold"},"lines":[],"validity":{"count":6,"unit":"months"}}', now() - interval '1 day', now() + interval '180 days', 'assigned', 'free', 0)`,
      [email],
    );
  }
  await t.db.query(
    "insert into public.email_subscribers (email, subscribed, changed_by) values ('meera@example.com', true, 'booking'), ('kiran@example.com', false, 'link')",
  );
});

afterAll(async () => {
  await t.db.close();
});

describe("insights clients", () => {
  it("puts every client in one life stage at the period's end and start, leaving the team out", async () => {
    const out = await clients(owner);
    expect(out.stages.now).toEqual({ new: 2, returning: 2, drifting: 1, lapsed: 1 });
    // 30 days ago: Neha and Ravi hadn't booked; Kiran's session was still ahead.
    expect(out.stages.before).toEqual({ new: 0, returning: 2, drifting: 1, lapsed: 1 });
    expect(out.badges).toEqual({ loyal: 1, onPlan: 1 });
    expect(out.everClients).toBe(6);
    expect(out.repeatClients).toBe(2);
    expect(out.origins).toEqual([
      { key: "instagram", count: 1 },
      { key: "team", count: 1 },
    ]);
    expect(out.series.reduce((sum, bucket) => sum + bucket.new, 0)).toBe(2);
    // The period before: Meera's second booking.
    expect(out.seriesBefore.reduce((sum, bucket) => sum + bucket.clients, 0)).toBe(1);
  });

  it("counts each of the last 12 months' new clients who came back, once the months have passed", async () => {
    const { cohorts } = await clients(owner);
    expect(cohorts).toHaveLength(12);
    expect(cohorts[0]!.month).toBe(istMonth(0));
    expect(cohorts[0]!.back).toEqual([null, null, null, null, null]);
    // The lapsed client's first booking is older than the grid.
    expect(cohorts.reduce((sum, row) => sum + row.clients, 0)).toBe(5);

    const month = istMonth(200);
    const meera = cohorts.find((row) => row.month === month)!;
    expect(meera.clients).toBe(1);
    // Back 160 days later: not within 1, 2 or 3 months, within 6 and 12.
    expect(meera.back).toEqual([1, 2, 3, 6, 12].map((n, i) => (passed(month, n) ? (i < 3 ? 0 : 1) : null)));
  });

  it("lists the clients behind each stage, badge and month, with who gets marketing emails", async () => {
    const returning = await list(owner, "returning");
    expect(returning.rows.map((row) => row.email)).toEqual(["meera@example.com", "kiran@example.com"]);
    expect(returning.subscribed).toBe(1);
    expect(returning.rows[1]!.aheadAt).not.toBeNull();
    expect(returning.rows[0]).toMatchObject({ sessions: 2, subscribed: true });
    expect(typeof returning.rows[0]!.paise).toBe("number");

    expect((await list(owner, "drifting")).rows.map((row) => row.email)).toEqual(["drifting@example.com"]);
    expect((await list(owner, "lapsed")).rows.map((row) => row.email)).toEqual(["lapsed@example.com"]);
    expect((await list(owner, "new")).rows.map((row) => row.email)).toEqual(["neha@example.com", "ravi@example.com"]);
    expect((await list(owner, "loyal")).rows.map((row) => row.email)).toEqual(["drifting@example.com"]);
    expect((await list(owner, "onPlan")).rows.map((row) => row.email)).toEqual(["meera@example.com"]);

    const cohort = await list(owner, "cohort", istMonth(200));
    expect(cohort.rows.map((row) => row.email)).toEqual(["meera@example.com"]);
    expect(cohort.rows[0]!.backAt).not.toBeNull();

    const paged = await list(owner, "new", null, 1);
    expect(paged.total).toBe(2);
    expect(paged.rows).toHaveLength(1);
  });

  it("shows the team counts and clients without money, and nobody else anything", async () => {
    const out = await clients(helper);
    expect(out.top.every((client) => client.paise === null)).toBe(true);
    expect((await list(helper, "returning")).rows.every((row) => row.paise === null)).toBe(true);

    const stranger = await t.createUser("stranger@example.com");
    await t.asUser(stranger);
    await expect(t.db.query(`select public.insights_clients(${PERIOD}, 'day')`)).rejects.toThrow(/not allowed/);
    await expect(list(stranger, "new")).rejects.toThrow(/not allowed/);
    await expect(list(owner, "everyone")).rejects.toThrow(/unknown list/);
    await expect(list(owner, "cohort")).rejects.toThrow(/which month/);
  });
});
