import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270107090000_payment_comebacks.sql`: who had trouble paying and came
 * back to the website afterwards - by the same browser, or by any browser the
 * client was signed in on - with when, how many visits, where the first came
 * from, and the latest visit (for their journey and the live dot).
 */

let t: TestDatabase;
let helper: string;

const MEERA = "40000000-0000-4000-8000-00000000000a";
const RAVI = "40000000-0000-4000-8000-00000000000b";
const ASHA_PHONE = "40000000-0000-4000-8000-00000000000c";
let visits = 0;

type Comeback = { at: string; visits: number; source: string; campaign: string | null; linkName: string | null; visit: string; seenAt: string | null };
type Row = { email: string; outcome: string; cameBack: Comeback | null };

/** A visit by `browser` that started `ago` minutes ago, seen `seen` minutes ago (null: left). */
const visit = async (browser: string, ago: number, options: { seen?: number | null; source?: string; campaign?: string; person?: string } = {}) => {
  visits += 1;
  const id = `50000000-0000-4000-8000-${String(visits).padStart(12, "0")}`;
  await t.asOwner();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, campaign, device, landing)
     values ($1, $2, 'VL-0000', (now() - make_interval(mins => $3)) at time zone 'Asia/Kolkata', now() - make_interval(mins => $3), now() - make_interval(mins => $3 - 1),
             $4, $5, 'mobile', '/en/')`,
    [id, browser, ago, options.source ?? "direct", options.campaign ?? null],
  );
  const seen = options.seen === undefined ? null : options.seen;
  await t.db.query("update public.site_visits set seen_at = case when $2::integer is null then null else now() - make_interval(mins => $2::integer) end where id = $1", [id, seen]);
  if (options.person) await t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [id, options.person]);
  return id;
};

/** A booking made from `browser` (null: not from the website) with one failed try two hours ago. */
const troubled = async (email: string, browser: string | null) => {
  const id = await t.createBooking(email);
  await t.asOwner();
  await t.db.query("update public.bookings set visitor_id = $2 where id = $1", [id, browser]);
  await t.db.query(
    `insert into public.payment_failures (kind, booking_id, email, provider, attempt, method, category, at)
     values ('error', $1, $2, 'phonepe', $3, 'upi', 'cancelled', now() - interval '2 hours')`,
    [id, email, `try-${id}`],
  );
  return id;
};

const problems = async (outcome = "all") => {
  await t.asUser(helper);
  const { rows } = await t.db.query<{ out: { total: number; rows: Row[] } }>(
    "select public.insights_payment_problems(now() - interval '30 days', now() + interval '1 minute', $1, 20, 0) as out",
    [outcome],
  );
  return rows[0]!.out;
};

let meeraLatest = "";

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  const asha = await t.createUser("asha@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // Meera: failed, came back from the reminder email an hour later, and again now (on the site).
  await visit(MEERA, 150);
  await troubled("meera@example.com", MEERA);
  await visit(MEERA, 60, { source: "email", campaign: "payment-trouble" });
  meeraLatest = await visit(MEERA, 10, { seen: 1 });

  // Ravi: his only visit is the one he failed in (it started before the try): not a comeback.
  await visit(RAVI, 150);
  await troubled("ravi@example.com", RAVI);

  // Asha: booked by the team (no browser on the booking), but signed in on her
  // phone last week; that phone came back half an hour ago, signed out.
  await visit(ASHA_PHONE, 7 * 24 * 60, { person: asha });
  await troubled("asha@example.com", null);
  await visit(ASHA_PHONE, 30, { source: "instagram" });
});

afterAll(async () => {
  await t.db.close();
});

describe("payment comebacks", () => {
  it("says who came back after their last failed try, when, how often and from where", async () => {
    const { rows } = await problems();
    const by = Object.fromEntries(rows.map((row) => [row.email, row.cameBack]));
    expect(by["meera@example.com"]).toMatchObject({ visits: 2, source: "email", campaign: "payment-trouble", linkName: null, visit: meeraLatest });
    expect(by["meera@example.com"]!.seenAt).not.toBeNull();
    expect(by["ravi@example.com"]).toBeNull();
    expect(by["asha@example.com"]).toMatchObject({ visits: 1, source: "instagram", seenAt: null });
  });

  it("lists only those who came back with 'back', however their payment ended", async () => {
    const back = await problems("back");
    expect(back.total).toBe(2);
    expect(back.rows.map((row) => row.email).sort()).toEqual(["asha@example.com", "meera@example.com"]);
  });

  it("counts who came back under each outcome for 'Did they pay in the end?'", async () => {
    const { rows } = await problems();
    await t.asUser(helper);
    const { rows: out } = await t.db.query<{ out: { outcomes: Record<string, number>; cameBack: Record<string, number> } }>(
      "select public.insights_payments(now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days', 'day') as out",
    );
    const expected = { recovered: 0, other: 0, open: 0, lost: 0 } as Record<string, number>;
    for (const row of rows) if (row.cameBack) expected[row.outcome]! += 1;
    expect(out[0]!.out.cameBack).toEqual(expected);
    expect(Object.values(out[0]!.out.cameBack).reduce((sum, n) => sum + n, 0)).toBe(2);
  });

  it("is for the team only", async () => {
    await t.asAnon();
    await expect(t.db.query("select public.payment_comeback(null, null, now())")).rejects.toThrow();
  });
});
