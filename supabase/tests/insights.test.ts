import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261218090000_insights.sql`: payment problems (each try once, follow-ups
 * claimed once), the website's visitor counter (hashes counted once a day,
 * steps once per visitor, tidied into daily and monthly rows), and the
 * dashboard's Insights functions (owners and the team; money for owners only).
 */
describe("insights", () => {
  let t: TestDatabase;
  let owner: string;
  let helper: string;
  let client: string;

  const HASH = (n: number) => n.toString(16).padStart(64, "0");
  const period = ["now() - interval '30 days'", "now() + interval '30 days'", "now() - interval '90 days'", "now() - interval '30 days'"].join(", ");

  /** A booking in a given state, made `ago` (an SQL interval) ago, starting `in` from now. */
  let hour = 0;
  const booking = async (email: string, status: string, options: { ago?: string; madeBy?: string | null; paidBy?: string; amount?: number; source?: string } = {}) => {
    await t.asOwner();
    hour += 1;
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, made_by, paid_by, source)
       values ('career-consultation', now() + make_interval(days => 3, hours => $1), now() + make_interval(days => 3, hours => $1, mins => 30),
               'Asha', $2, $3, $4::public.booking_status, now() - $5::interval, $6, $7, $8)
       returning id`,
      [hour, email, options.amount ?? 150000, status, options.ago ?? "1 day", options.madeBy ?? null, options.paidBy ?? "online", options.source ?? null],
    );
    return rows[0]!.id;
  };

  const failure = (bookingId: string, attempt: string, kind = "error", category = "declined") =>
    t.db.query<{ added: boolean }>(
      `select public.note_payment_failure($1, $2, null, 'asha@example.com', 'razorpay', $3, 'upi', 'BAD_REQUEST_ERROR', 'Payment declined by bank', 'bank', $4, 150000) as added`,
      [kind, bookingId, attempt, category],
    );

  const call = async <T>(user: string, fn: string): Promise<T> => {
    await t.asUser(user);
    const { rows } = await t.db.query<{ out: T }>(`select public.${fn}(${period}, 'week') as out`);
    return rows[0]!.out;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    helper = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("notes each failed try once, and nobody on the website reads them", async () => {
    const id = await booking("asha@example.com", "held");
    await t.asOwner();
    expect((await failure(id, "pay_1")).rows[0]?.added).toBe(true);
    expect((await failure(id, "pay_1")).rows[0]?.added).toBe(false); // the webhook and the payment check both saw it
    expect((await failure(id, "pay_2")).rows[0]?.added).toBe(true);
    const { rows } = await t.db.query<{ n: number }>("select count(*)::int as n from public.payment_failures where booking_id = $1", [id]);
    expect(rows[0]?.n).toBe(2);
    await expect(t.db.query("insert into public.payment_failures (kind, booking_id, email, attempt, category) values ('bogus', $1, 'a@b.co', 'x', 'other')", [id])).rejects.toThrow(/kind_check/);

    for (const who of [owner, helper, client]) {
      await t.asUser(who);
      await expect(t.db.query("select * from public.payment_failures")).rejects.toThrow(/permission denied/);
      await expect(t.db.query("select public.note_payment_failure('error', null, null, 'a@b.co', '', 'z', null, null, null, null, 'other', null)")).rejects.toThrow(/permission denied/);
    }
  });

  it("claims a follow-up once, an hour after the last try, and never for old ones", async () => {
    const id = await booking("ravi@example.com", "expired");
    await t.asOwner();
    await t.db.query(
      "insert into public.payment_failures (kind, booking_id, email, provider, attempt, category, at) values ('dropped', $1, 'ravi@example.com', '', 'drop-1', 'closed', now() - interval '90 minutes')",
      [id],
    );
    const old = await booking("old@example.com", "expired");
    await t.db.query(
      "insert into public.payment_failures (kind, booking_id, email, provider, attempt, category, at) values ('error', $1, 'old@example.com', 'razorpay', 'pay_old', 'declined', now() - interval '5 days')",
      [old],
    );
    const fresh = await booking("new@example.com", "held");
    await t.db.query("insert into public.payment_failures (kind, booking_id, email, provider, attempt, category) values ('error', $1, 'new@example.com', 'razorpay', 'pay_new', 'declined')", [fresh]);

    const first = await t.db.query<{ booking_id: string; tries: number; last_kind: string }>("select * from public.claim_payment_followups()");
    expect(first.rows.map((row) => row.booking_id)).toContain(id);
    expect(first.rows.map((row) => row.booking_id)).not.toContain(old);
    expect(first.rows.map((row) => row.booking_id)).not.toContain(fresh);
    expect(first.rows.find((row) => row.booking_id === id)?.last_kind).toBe("dropped");
    const again = await t.db.query("select * from public.claim_payment_followups()");
    expect(again.rows).toHaveLength(0);
    await t.db.query("select public.mark_payment_followup($1, null, 'emailed')", [id]);
    const { rows } = await t.db.query<{ outcome: string }>("select outcome from public.payment_followups where booking_id = $1", [id]);
    expect(rows[0]?.outcome).toBe("emailed");
  });

  it("counts a visitor once a day and each step once, with their source, device and language", async () => {
    await t.asOwner();
    const { rows: salts } = await t.db.query<{ day: string; salt: string }>("select * from public.visitor_salt()");
    const { rows: again } = await t.db.query<{ salt: string }>("select * from public.visitor_salt()");
    expect(again[0]?.salt).toBe(salts[0]?.salt);
    expect(salts[0]?.salt).toMatch(/^[0-9a-f]{64}$/);

    const visit = (visitor: string, view: boolean, steps: number, path: string, source = "google") =>
      t.db.query("select public.record_visit(public.ist_today(), $1, $2, $3::smallint, $4, $5, 'mobile', 'en')", [visitor, view, steps, path, source]);
    await visit(HASH(1), true, 0, "/en/");
    await visit(HASH(1), true, 1, "/en/consultations/");
    await visit(HASH(1), true, 1, "/en/consultations/career/");
    await visit(HASH(1), false, 2, "/en/book/");
    await visit(HASH(1), false, 2, "/en/book/");
    await visit(HASH(2), true, 0, "/hi/", "instagram");
    await t.db.query("select public.record_visit(public.ist_today() - 1, $1, true, 0::smallint, '/en/', 'google', 'mobile', 'en')", [HASH(3)]); // not today: ignored

    const { rows } = await t.db.query<{ visitors: number; views: number; consult: number; form: number; pages: Record<string, number>; sources: Record<string, number> }>(
      "select visitors, views, consult, form, pages, sources from public.site_days where day = public.ist_today()",
    );
    expect(rows[0]).toMatchObject({ visitors: 2, views: 4, consult: 1, form: 1 });
    expect(rows[0]?.pages["/en/consultations/"]).toBe(1);
    expect(rows[0]?.sources).toEqual({ google: 1, instagram: 1 });
    await expect(visit("not-a-hash", true, 0, "/en/")).rejects.toThrow(/visitor_check/);

    await t.asUser(owner);
    await expect(t.db.query("select * from public.site_visitors")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select public.visitor_salt()")).rejects.toThrow(/permission denied/);
  });

  it("tidies: old hashes and secrets go, finished days keep their top 10, old days and problems become months", async () => {
    await t.asOwner();
    await t.db.query("insert into public.site_visitors (day, visitor) values (public.ist_today() - 1, $1)", [HASH(9)]);
    await t.db.query("insert into public.visitor_salts (day, salt) values (public.ist_today() - 1, 'old')");
    const pages = Object.fromEntries(Array.from({ length: 14 }, (_, n) => [`/en/p${n}/`, n + 1]));
    await t.db.query("insert into public.site_days (day, visitors, views, pages) values (public.ist_today() - 2, 5, 10, $1)", [JSON.stringify(pages)]);
    await t.db.query("insert into public.site_days (day, visitors, views) values ((date_trunc('month', public.ist_today()::timestamp) - interval '14 months')::date, 3, 4), ((date_trunc('month', public.ist_today()::timestamp) - interval '14 months')::date + 1, 2, 2)");
    const old = await booking("gone@example.com", "expired");
    await t.db.query("insert into public.payment_failures (kind, booking_id, email, provider, attempt, category, at) values ('error', $1, 'gone@example.com', 'cashfree', 'cf_1', 'balance', now() - interval '15 months')", [old]);

    await t.db.query("select public.tidy_insights()");
    const left = await t.db.query<{ n: number }>("select count(*)::int as n from public.site_visitors where day < public.ist_today()");
    expect(left.rows[0]?.n).toBe(0);
    const salts = await t.db.query<{ n: number }>("select count(*)::int as n from public.visitor_salts where day < public.ist_today()");
    expect(salts.rows[0]?.n).toBe(0);
    const { rows: days } = await t.db.query<{ pages: Record<string, number>; closed: boolean }>("select pages, closed from public.site_days where day = public.ist_today() - 2");
    expect(days[0]?.closed).toBe(true);
    expect(Object.keys(days[0]!.pages)).toHaveLength(11);
    expect(days[0]?.pages.other).toBe(1 + 2 + 3 + 4);
    const { rows: months } = await t.db.query<{ visitors: number; views: number }>("select visitors, views from public.site_months");
    expect(months).toEqual([{ visitors: 5, views: 6 }]);
    const { rows: failed } = await t.db.query<{ failures: number }>("select failures from public.payment_failure_months where provider = 'cashfree'");
    expect(failed[0]?.failures).toBe(1);
    const gone = await t.db.query<{ n: number }>("select count(*)::int as n from public.payment_failures where attempt = 'cf_1'");
    expect(gone.rows[0]?.n).toBe(0);
  });

  it("works out the overview, bookings, clients and payment problems for owners and the team", async () => {
    await booking("meera@example.com", "confirmed", { ago: "40 days" }); // her first: before the period
    const second = await booking("meera@example.com", "awaiting_approval", { ago: "2 days", source: "instagram" });
    await booking("kiran@example.com", "awaiting_approval", { ago: "3 days" });
    await booking("kiran@example.com", "declined", { ago: "3 days" });
    await booking("team@example.com", "confirmed", { ago: "1 day", madeBy: owner, paidBy: "outside", amount: 200000 });
    await t.asOwner();
    await t.db.query("insert into public.payments (booking_id, provider, provider_order_id, amount_paise, status, captured_at) values ($1, 'razorpay', 'order_m2', 150000, 'captured', now() - interval '2 days')", [second]);

    const overview = await call<{ now: { bookings: number; newClients: number; money: number | null }; funnel: { visitors: number; sent: number; again: number } }>(owner, "insights_overview");
    expect(overview.now.newClients).toBeGreaterThanOrEqual(2); // kiran and the team's client; meera isn't new
    expect(overview.now.money).toBe(150000 + 200000);
    expect(overview.funnel.visitors).toBe(2 + 5); // today's two, and the tidied day's five
    expect(overview.funnel.again).toBeGreaterThanOrEqual(1);
    const forTeam = await call<{ now: { money: number | null } }>(helper, "insights_overview");
    expect(forTeam.now.money).toBeNull();

    const bookings = await call<{ ways: { team: number }; sources: { key: string; count: number }[]; statuses: { declined: number } }>(helper, "insights_bookings");
    expect(bookings.ways.team).toBeGreaterThanOrEqual(1);
    expect(bookings.statuses.declined).toBeGreaterThanOrEqual(1);
    expect(bookings.sources.find((row) => row.key === "instagram")?.count).toBe(1);

    const clients = await call<{ returning: number; top: { email: string; paise: number | null }[] }>(helper, "insights_clients");
    expect(clients.returning).toBeGreaterThanOrEqual(1);
    expect(clients.top.every((row) => row.paise === null)).toBe(true);
    const clientsOwner = await call<{ top: { email: string; paise: number | null }[] }>(owner, "insights_clients");
    expect(clientsOwner.top.find((row) => row.email === "meera@example.com")?.paise).toBe(150000);

    const payments = await call<{ now: { errors: number; dropped: number }; categories: { key: string }[]; outcomes: { lost: number; open: number } }>(helper, "insights_payments");
    expect(payments.now.errors).toBeGreaterThanOrEqual(2);
    expect(payments.now.dropped).toBe(1);
    expect(payments.categories.map((row) => row.key)).toContain("closed");

    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; rows: { email: string; paise: number | null; tries: { reason: string }[] }[] } }>(
      "select public.insights_payment_problems(now() - interval '30 days', now() + interval '1 day', 'all', 20, 0) as out",
    );
    const asha = rows[0]!.out.rows.find((row) => row.email === "asha@example.com");
    expect(asha?.tries).toHaveLength(2);
    expect(asha?.paise).toBeNull();
    expect(rows[0]!.out.total).toBeGreaterThanOrEqual(2);

    await expect(call(helper, "insights_money")).rejects.toThrow(/owners only/);
    const money = await call<{ now: { online: number; direct: number } }>(owner, "insights_money");
    expect(money.now).toMatchObject({ online: 150000, direct: 200000 });

    const plans = await call<{ offers: unknown; marketing: unknown; reviews: { shown: number } }>(helper, "insights_plans");
    expect(plans.offers).toBeNull();
    expect(plans.marketing).toBeNull();
    const website = await call<{ now: { visitors: number }; pages: Record<string, number> }>(helper, "insights_website");
    expect(website.now.visitors).toBe(2 + 5);
  });

  it("refuses clients, visitors and silly periods", async () => {
    await expect(call(client, "insights_overview")).rejects.toThrow(/not allowed/);
    await t.asAnon();
    await expect(t.db.query(`select public.insights_overview(${period}, 'week')`)).rejects.toThrow(/permission denied/);
    await t.asUser(owner);
    await expect(t.db.query("select public.insights_overview(now(), now() - interval '1 day', now(), now(), 'day')")).rejects.toThrow(/bad period/);
  });
});
