import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270101090000_insights_alerts.sql`: the Team page's alert settings (the
 * Monday email for owners only, its language, urgent alerts for everyone),
 * each alert claimed once, the Monday email's week (`insights_weekly`) and
 * the urgent pushes' facts (`insights_urgent`). The team's own emails are
 * left out, and only the backend can ask.
 */

let t: TestDatabase;
let owner: string;
let helper: string;
let hour = 0;

type Parts = { bookings: number; money: number; visitors: number; newClients: number };
type Weekly = {
  exact: boolean;
  now: Parts;
  before: Parts;
  best: { bookings: boolean; money: boolean };
  sources: { key: string; bookings: number }[];
  offers: { name: string; code: string | null; uses: number; newClients: number }[];
  failures: { week: number; usual: number };
  drifting: { now: number; before: number };
  todo: { requests: number; refunds: number; interested: number; ending: number; drifting: number };
};
type Urgent = {
  failing: { gateway: string; failed: number; people: number }[];
  paid: number;
  expiring: { id: string; name: string; service: string; startsAt: string; confirmBy: string }[];
  quiet: {
    lastId: string | null;
    lastAt: string | null;
    keptFrom: string | null;
    recent: number;
    usualGapHours: number | null;
    visitsFrom: string | null;
    visitorsSince: number;
    daysSince: number | null;
    usualVisitors: number;
  };
};

/** A booking made `made` days ago (fractions allowed), paid directly (₹1,000), starting `starts` days from now. */
const booking = async (email: string, made: number, options: { status?: string; source?: string; offer?: string; starts?: number; confirmBy?: string } = {}) => {
  await t.asOwner();
  hour += 1;
  const { rows } = await t.db.query<{ id: string }>(
    `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, paid_by, source, offer_id, confirm_by)
     values ('career-consultation', now() + make_interval(days => $7::integer, hours => ${hour}), now() + make_interval(days => $7::integer, hours => ${hour}, mins => 30),
             $1, $2, 100000, $3::public.booking_status, now() - make_interval(secs => $4::double precision * 86400), 'outside', $5, $6, $8::timestamptz)
     returning id`,
    [email.split("@")[0], email, options.status ?? "confirmed", made, options.source ?? null, options.offer ?? null, options.starts ?? 3, options.confirmBy ?? null],
  );
  return rows[0]!.id;
};

const weekly = async () => {
  await t.asOwner();
  const { rows } = await t.db.query<{ out: Weekly }>("select public.insights_weekly(now() - interval '7 days', now()) as out");
  return rows[0]!.out;
};

const urgent = async () => {
  await t.asOwner();
  const { rows } = await t.db.query<{ out: Urgent }>("select public.insights_urgent() as out");
  return rows[0]!.out;
};

const failure = async (email: string, minutesAgo: number, kind = "error", provider = "phonepe") => {
  const booking = await t.createBooking(email);
  await t.db.query(
    `insert into public.payment_failures (kind, booking_id, email, provider, attempt, category, at)
     values ($1, $2, $3, $4, gen_random_uuid()::text, 'declined', now() - make_interval(mins => $5))`,
    [kind, booking, email, provider, minutesAgo],
  );
};

beforeAll(async () => {
  t = await createTestDatabase();
  owner = await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
});

afterAll(async () => {
  await t.db.close();
});

describe("the Team page's alert settings", () => {
  type Member = { email: string; weekly_email: boolean; weekly_locale: string; urgent_push: boolean };
  const team = async (user: string) => {
    await t.asUser(user);
    return (await t.db.query<Member>("select email, weekly_email, weekly_locale, urgent_push from public.team()")).rows;
  };

  it("starts with the Monday email on for owners only, in English, and urgent alerts on for everyone", async () => {
    expect(await team(owner)).toEqual([
      { email: "siddhesh@example.com", weekly_email: true, weekly_locale: "en", urgent_push: true },
      { email: "helper@example.com", weekly_email: false, weekly_locale: "en", urgent_push: true },
    ]);
  });

  it("lets an owner change anyone's; a team member never gets the Monday email, and can't change settings", async () => {
    await t.asUser(owner);
    await t.db.query("update public.admin_emails set weekly_locale = 'mr', urgent_push = false where email = 'siddhesh@example.com'");
    await t.db.query("update public.admin_emails set weekly_email = true where email = 'helper@example.com'");
    expect(await team(owner)).toEqual([
      { email: "siddhesh@example.com", weekly_email: true, weekly_locale: "mr", urgent_push: false },
      { email: "helper@example.com", weekly_email: false, weekly_locale: "en", urgent_push: true },
    ]);
    await t.asUser(helper);
    await t.db.query("update public.admin_emails set urgent_push = false where email = 'helper@example.com'");
    await t.asOwner();
    const { rows } = await t.db.query<{ urgent_push: boolean }>("select urgent_push from public.admin_emails where email = 'helper@example.com'");
    expect(rows[0]!.urgent_push).toBe(true);
    await t.asUser(owner);
    await expect(t.db.query("update public.admin_emails set weekly_locale = 'fr' where email = 'siddhesh@example.com'")).rejects.toThrow();
    await t.db.query("update public.admin_emails set weekly_locale = 'en', urgent_push = true, weekly_email = null");
  });
});

describe("each alert once", () => {
  it("claims an alert the first time only, and can give it back", async () => {
    await t.asOwner();
    const claim = async () => (await t.db.query<{ ok: boolean }>("select public.claim_insights_alert('weekly', '2026-12-14|siddhesh@example.com') as ok")).rows[0]!.ok;
    expect(await claim()).toBe(true);
    expect(await claim()).toBe(false);
    await t.db.query("select public.release_insights_alert('weekly', '2026-12-14|siddhesh@example.com')");
    expect(await claim()).toBe(true);
  });

  it("is for the backend only", async () => {
    await t.asUser(owner);
    await expect(t.db.query("select public.claim_insights_alert('weekly', 'x')")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select public.insights_weekly(now() - interval '7 days', now())")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select public.insights_urgent()")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select * from public.insights_alerts_sent")).rejects.toThrow(/permission denied/);
  });
});

describe("the Monday email's week", () => {
  it("counts the week against the one before, with sources, offers, drifting clients and to-dos", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("insert into public.offers (name, kind, code, discount_type, percent) values ('Welcome', 'code', 'HELLO', 'percent', 10) returning id");
    const offer = rows[0]!.id;
    // A client last seen 8 months ago is drifting at both ends of the week.
    await booking("old@example.com", 240, { starts: -239 });
    // This week: three bookings from two new clients, two from Instagram, one with the offer.
    await booking("asha@example.com", 2, { source: "instagram", offer });
    await booking("asha@example.com", 1, { source: "instagram" });
    await booking("ravi@example.com", 3, { source: "google" });
    // The week before: one, from a new client.
    await booking("meera@example.com", 10);
    // A request waiting, and the team's own test (left out).
    await booking("neha@example.com", 0.5, { status: "awaiting_approval" });
    await booking("helper@example.com", 1, { source: "instagram" });

    const week = await weekly();
    expect(week.now).toMatchObject({ bookings: 4, newClients: 3, money: 400000 });
    expect(week.before).toMatchObject({ bookings: 1, newClients: 1, money: 100000 });
    expect(week.sources).toEqual([
      { key: "instagram", bookings: 2 },
      { key: "google", bookings: 1 },
    ]);
    expect(week.offers).toEqual([{ name: "Welcome", code: "HELLO", uses: 1, newClients: 1 }]);
    expect(week.drifting).toEqual({ now: 1, before: 1 });
    expect(week.todo).toMatchObject({ requests: 1, refunds: 0, ending: 0, drifting: 1 });
    // Too few earlier weeks to call it a best week.
    expect(week.best).toEqual({ bookings: false, money: false });
  });
});

describe("the urgent pushes' facts", () => {
  it("counts each gateway's failed tries in the last hour and the people, leaving closed windows and the team out", async () => {
    await failure("p1@example.com", 10);
    await failure("p2@example.com", 20);
    await failure("p2@example.com", 30, "not_opened");
    await failure("p3@example.com", 5, "dropped");
    await failure("p4@example.com", 90);
    await failure("helper@example.com", 5);
    await failure("p5@example.com", 15, "error", "cashfree");
    const facts = await urgent();
    expect(facts.failing).toEqual([
      { gateway: "phonepe", failed: 3, people: 2 },
      { gateway: "cashfree", failed: 1, people: 1 },
    ]);
    expect(facts.paid).toBe(0);
  });

  it("finds requests whose confirm-by deadline is within 2 hours", async () => {
    const soon = await booking("soon@example.com", 0.2, { status: "awaiting_approval", confirmBy: new Date(Date.now() + 90 * 60_000).toISOString() });
    await booking("later@example.com", 0.2, { status: "awaiting_approval", confirmBy: new Date(Date.now() + 5 * 3600_000).toISOString() });
    const facts = await urgent();
    expect(facts.expiring.map((item) => item.id)).toEqual([soon]);
    expect(facts.expiring[0]).toMatchObject({ name: "soon", service: "career-consultation" });
  });

  it("gives the last booking, the usual gap and visitors since it", async () => {
    await t.asOwner();
    await t.db.query("delete from public.bookings");
    const last = await booking("q1@example.com", 4);
    await booking("q2@example.com", 6);
    await booking("q3@example.com", 8);
    await booking("q4@example.com", 100);
    await t.db.query("insert into public.site_days (day, visitors) select public.ist_today() - n, 10 from generate_series(0, 60) n on conflict (day) do update set visitors = 10");
    const { quiet } = await urgent();
    expect(quiet.lastId).toBe(last);
    expect(quiet.recent).toBe(3);
    expect(quiet.usualGapHours).toBe(48);
    expect(quiet.daysSince).toBeGreaterThanOrEqual(3);
    expect(quiet.visitorsSince).toBe(10 * quiet.daysSince!);
    expect(quiet.usualVisitors).toBe(10);
  });
});
