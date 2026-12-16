import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261231090000_insights_offers_plans.sql`: Insights → Offers & plans in the
 * command centre's style. Each offer's uses, free requests, new clients won
 * and (owners) discount and money brought in, with totals for the period
 * before; codes typed on the booking page; plans running, ending, started
 * and renewed; the clients whose plan ends soon; reviews and kundlis for the
 * Website tab. The team's own emails are left out, and the team sees no money.
 */

let t: TestDatabase;
let owner: string;
let helper: string;
let hour = 0;
let diwali: string;
let free: string;

type Totals = { uses: number; free: number; newClients: number; discount: number | null; paise: number | null };
type OffersPlans = {
  offers: { id: string; name: string; code: string | null; uses: number; free: number; newClients: number; discount: number | null; paise: number | null }[];
  totals: { now: Totals; before: Totals };
  codes: { tried: number; worked: number; failed: number };
  plans: {
    active: { plans: number; packs: number };
    endingSoon: number;
    started: { plans: number; packs: number; bought: number; free: number };
    renewals: { ended: number; renewed: number };
    credits: { given: number; used: number; unused: number };
    links: { sent: number; paid: number; expired: number; waiting: number };
    checkouts: { started: number; paid: number };
    paise: number | null;
  };
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";

/** A booking that went through, made `made` days ago, paid directly; `offer` takes `discount` off ₹1,500. */
const booking = async (email: string, made: number, options: { offer?: string; discount?: number; status?: string } = {}) => {
  await t.asOwner();
  hour += 1;
  const discount = options.discount ?? 0;
  const amount = 150000 - discount;
  await t.db.query(
    `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, paid_by, offer_id, offer_discount_paise)
     values ('career-consultation', now() + make_interval(days => 3, hours => ${hour}), now() + make_interval(days => 3, hours => ${hour}, mins => 30), $1, $2, $3,
             $4::public.booking_status, now() - make_interval(days => ${made}), $5, $6, $7)`,
    [email.split("@")[0], email, amount, options.status ?? "confirmed", amount === 0 ? "free" : "outside", options.offer ?? null, discount],
  );
};

/** A plan (`kind`) for `email`, made `made` days ago, ending `ends` days from now (negative: ended). */
const plan = async (email: string, made: number, ends: number, kind = "plan") => {
  await t.asOwner();
  await t.db.query(
    `insert into public.client_subscriptions (email, contact_name, kind, snapshot, starts_at, ends_at, source, paid_by, amount_paise, created_at)
     values ($1, 'Plan', $2, '{"name":{"en":"Gold"},"lines":[{"id":"l1","services":["career-consultation"],"credits":4}],"validity":{"count":6,"unit":"months"}}',
             now() - make_interval(days => ${made}), now() + make_interval(days => ${ends}), 'assigned', 'outside', 400000, now() - make_interval(days => ${made}))`,
    [email, kind],
  );
};

const offersPlans = async (user: string) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: OffersPlans }>(`select public.insights_plans(${PERIOD}, 'day') as out`);
  return rows[0]!.out;
};

beforeAll(async () => {
  t = await createTestDatabase();
  owner = await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  const { rows } = await t.db.query<{ id: string }>(
    "insert into public.offers (name, kind, code, discount_type, percent) values ('Diwali', 'code', 'DIWALI', 'percent', 10), ('First free', 'sale', null, 'percent', 100) returning id",
  );
  diwali = rows[0]!.id;
  free = rows[1]!.id;

  // Asha's first booking, with Diwali: a new client won.
  await booking("asha@example.com", 5, { offer: diwali, discount: 15000 });
  // Ravi booked before (100 days ago), then used Diwali: not new.
  await booking("ravi@example.com", 100);
  await booking("ravi@example.com", 3, { offer: diwali, discount: 15000 });
  // Meera's first booking, free with First free.
  await booking("meera@example.com", 2, { offer: free, discount: 150000 });
  // Not counted: the team's own test, and a declined request.
  await booking("helper@example.com", 1, { offer: diwali, discount: 15000 });
  await booking("declined@example.com", 1, { offer: diwali, discount: 15000, status: "declined" });
  // The period before: Kiran's first booking, with Diwali.
  await booking("kiran@example.com", 40, { offer: diwali, discount: 15000 });

  // Codes typed today: 3 tried, 2 worked, 1 didn't.
  await t.db.query(
    `insert into public.site_days (day, visitors, views, steps, pages) values (public.ist_today(), 5, 9, '{"code": 3, "code_ok": 2, "code_bad": 1}', '{}')`,
  );

  // Meera's plan ends in 10 days. Ravi's pack ended 5 days ago and he started a plan 2 days ago (renewed);
  // Kiran's plan ended 10 days ago (not renewed). The team's own plan is left out.
  await plan("meera@example.com", 5, 10);
  await plan("ravi@example.com", 100, -5, "credits");
  await plan("ravi@example.com", 2, 180);
  await plan("kiran@example.com", 120, -10);
  await plan("helper@example.com", 1, 5);
});

afterAll(async () => {
  await t.db.close();
});

describe("insights offers and plans", () => {
  it("adds up each offer: uses, free requests, new clients won, discount and money brought in", async () => {
    const out = await offersPlans(owner);
    expect(out.offers).toEqual([
      { id: diwali, name: "Diwali", code: "DIWALI", uses: 2, free: 0, newClients: 1, discount: 30000, paise: 270000 },
      { id: free, name: "First free", code: null, uses: 1, free: 1, newClients: 1, discount: 150000, paise: 0 },
    ]);
    expect(out.totals.now).toEqual({ uses: 3, free: 1, newClients: 2, discount: 180000, paise: 270000 });
    expect(out.totals.before).toEqual({ uses: 1, free: 0, newClients: 1, discount: 15000, paise: 135000 });
    expect(out.codes).toEqual({ tried: 3, worked: 2, failed: 1 });
  });

  it("counts plans running, ending soon, started and renewed, without the team's", async () => {
    const { plans } = await offersPlans(owner);
    expect(plans.active).toEqual({ plans: 2, packs: 0 });
    expect(plans.endingSoon).toBe(1);
    expect(plans.started).toMatchObject({ plans: 2, packs: 0 });
    expect(plans.renewals).toEqual({ ended: 2, renewed: 1 });
    expect(plans.credits.given).toBe(8);
    expect(plans.credits.unused).toBe(8);
    expect(plans.paise).toBe(800000);
  });

  it("lists the clients whose plan ends soon, with its name and end", async () => {
    await t.asUser(owner);
    const { rows } = await t.db.query<{ out: { total: number; rows: { email: string; planName: string; planEndsAt: string }[] } }>(
      "select public.insights_client_rows('ending', now() - interval '30 days', now() + interval '1 minute') as out",
    );
    expect(rows[0]!.out.total).toBe(1);
    expect(rows[0]!.out.rows[0]).toMatchObject({ email: "meera@example.com", planName: "Gold" });
    expect(rows[0]!.out.rows[0]!.planEndsAt).not.toBeNull();
  });

  it("shows the team counts without money, and the Website tab's reviews and kundlis", async () => {
    const out = await offersPlans(helper);
    expect(out.offers.every((offer) => offer.discount === null && offer.paise === null)).toBe(true);
    expect(out.offers[0]).toMatchObject({ uses: 2, newClients: 1 });
    expect(out.totals.now).toMatchObject({ uses: 3, discount: null, paise: null });
    expect(out.plans.paise).toBeNull();

    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { reviews: { received: number; shown: number }; kundlis: number } }>(
      "select public.insights_website_extras(now() - interval '30 days', now() + interval '1 minute') as out",
    );
    expect(rows[0]!.out).toEqual({ reviews: { received: 0, shown: 0 }, kundlis: 0 });

    const stranger = await t.createUser("stranger@example.com");
    await t.asUser(stranger);
    await expect(t.db.query(`select public.insights_plans(${PERIOD}, 'day')`)).rejects.toThrow(/not allowed/);
    await expect(t.db.query("select public.insights_website_extras(now() - interval '1 day', now())")).rejects.toThrow(/not allowed/);
  });
});
