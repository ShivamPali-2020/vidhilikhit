import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261228090000_insights_revenue_consultations.sql`: Revenue (owners) is
 * the money ledger in parts, by day, as a waterfall from full price to net,
 * and by consultation, gateway, method and offer. Consultations has what each
 * consultation really earns (credit bookings at their plan's price per
 * credit, free ones counted), how bookings were made, busy hours and Year at
 * a glance. The team's own tests are left out.
 */

let t: TestDatabase;
let owner: string;
let helper: string;
let hour = 0;
let ids = 0;

type BookingOptions = {
  email?: string;
  service?: string;
  created?: string;
  starts?: string;
  status?: string;
  madeBy?: string | null;
  paidBy?: string;
  paidVia?: string | null;
  amount?: number;
  visitor?: string | null;
  subscription?: string | null;
  line?: string | null;
};

/** A booking; `created` and `starts` are SQL expressions (default: made a day ago, starting in three days). */
const booking = async (options: BookingOptions = {}) => {
  await t.asOwner();
  hour += 1;
  const starts = options.starts ?? `now() + make_interval(days => 3, hours => ${hour})`;
  const { rows } = await t.db.query<{ id: string }>(
    `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, made_by, paid_by, paid_via, visitor_id, subscription_id, subscription_line)
     values ($1, ${starts}, ${starts} + interval '30 minutes', 'Asha', $2, $3, $4::public.booking_status, ${options.created ?? "now() - interval '1 day'"}, $5, $6, $7, $8, $9, $10)
     returning id`,
    [
      options.service ?? "career-consultation",
      options.email ?? "asha@example.com",
      options.amount ?? 150000,
      options.status ?? "confirmed",
      options.madeBy ?? null,
      options.paidBy ?? "online",
      options.paidVia ?? null,
      options.visitor ?? null,
      options.subscription ?? null,
      options.line ?? null,
    ],
  );
  return rows[0]!.id;
};

/** An online charge for a booking, `at` an SQL timestamp; returns the payment. */
const paid = async (bookingId: string, paise: number, at: string) => {
  await t.asOwner();
  ids += 1;
  const { rows } = await t.db.query<{ id: string }>(
    `insert into public.payments (booking_id, provider, provider_order_id, amount_paise, status, method, captured_at) values ($1, 'phonepe', $2, $3, 'captured', 'upi', ${at}) returning id`,
    [bookingId, `order_${ids}`, paise],
  );
  return rows[0]!.id;
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";

type Parts = { online: number; direct: number; plans: number; refunds: number; net: number };
type Revenue = {
  now: Parts;
  before: Parts;
  days: (Omit<Parts, "net"> & { day: string })[];
  daysBefore: (Omit<Parts, "net"> & { day: string })[];
  waterfall: { full: number; offers: number; gateways: number; refunds: number; net: number };
  services: { key: string; paise: number; count: number; refunds: number }[];
  gateways: { key: string; paise: number; count: number }[];
  methods: { key: string; paise: number; count: number }[];
  offers: { key: string; count: number; discount: number; paise: number }[];
  refundReasons: { key: string; count: number; paise: number }[];
};

type Consultations = {
  owner: boolean;
  total: number;
  before: number;
  held: number;
  services: { slug: string; combo: boolean; bookings: number; free: number; credit: number; paise: number | null; creditPaise: number | null; sessions: number; sessionsPaise: number | null }[];
  ways: { website: number; whatsapp: number; team: number; free: number; credit: number };
  series: { bucket: string; bookings: number }[];
  seriesBefore: { bucket: string; bookings: number }[];
  heat: { day: number; hour: number; count: number }[];
  leadDays: number | null;
  waitHours: number | null;
  year: { day: string; bookings: number; paise: number | null }[];
  yearFrom: string;
};

const call = async <T>(user: string, fn: string) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: T }>(`select public.${fn}(${PERIOD}, 'day') as out`);
  return rows[0]!.out;
};

beforeAll(async () => {
  t = await createTestDatabase();
  owner = await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.createUser("asha@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // Online, with our offer: ₹1,500 paid of ₹1,800.
  const offered = await booking({ created: "now() - interval '2 days'" });
  await t.db.query("update public.bookings set offer_label = 'DIWALI', offer_discount_paise = 30000, list_price_paise = 180000 where id = $1", [offered]);
  await paid(offered, 150000, "now() - interval '2 days'");
  // Online, ₹500 of it refunded today.
  const refunded = await booking({ created: "now() - interval '2 days'" });
  const payment = await paid(refunded, 150000, "now() - interval '2 days'");
  await t.db.query("insert into public.refunds (payment_id, booking_id, amount_paise, status, reason) values ($1, $2, 50000, 'processed', 'late cancellation')", [payment, refunded]);
  // Paid directly, made by the team from a WhatsApp chat with a website code.
  await booking({ service: "kundli-reading", madeBy: owner, paidBy: "outside", paidVia: "cash", amount: 100000, visitor: "00000000-0000-4000-8000-0000000000aa" });
  // A plan of 4 credits for ₹4,000, paid directly, and a booking with one of them (worth ₹1,000).
  const { rows } = await t.db.query<{ id: string }>(
    `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise, created_at)
     values ('asha@example.com', 'Asha', '{"name":{"en":"Gold"},"lines":[{"id":"l1","services":["career-consultation"],"credits":4}],"validity":{"count":6,"unit":"months"}}',
             now() - interval '1 day', now() + interval '180 days', 'assigned', 'outside', 400000, now() - interval '1 day') returning id`,
  );
  await booking({ paidBy: "subscription", amount: 0, subscription: rows[0]!.id, line: "l1" });
  // Free.
  await booking({ paidBy: "free", amount: 0 });
  // The team's own test: left out.
  const test = await booking({ email: "helper@example.com" });
  await paid(test, 999, "now() - interval '1 day'");

  // The period before: a booking paid then, and one held in this period (booked before it).
  const earlier = await booking({ created: "now() - interval '40 days'", starts: "now() - interval '39 days'", status: "completed" });
  await paid(earlier, 80000, "now() - interval '40 days'");
  const heldNow = await booking({ created: "now() - interval '50 days'", starts: "now() - interval '5 days'", status: "completed" });
  await paid(heldNow, 70000, "now() - interval '50 days'");
});

afterAll(async () => {
  await t?.db.close();
});

describe("revenue", () => {
  it("adds up the ledger in parts, without the team's tests", async () => {
    const out = await call<Revenue>(owner, "insights_revenue");
    expect(out.now).toEqual({ online: 300000, direct: 100000, plans: 400000, refunds: 50000, net: 750000 });
    expect(out.before).toEqual({ online: 150000, direct: 0, plans: 0, refunds: 0, net: 150000 });
    expect(out.days).toHaveLength(3);
    expect(out.days.reduce((sum, day) => sum + day.online + day.direct + day.plans - day.refunds, 0)).toBe(750000);
    expect(out.daysBefore).toHaveLength(2);
  });

  it("goes from full price to net, and it adds up", async () => {
    const { waterfall } = await call<Revenue>(owner, "insights_revenue");
    expect(waterfall).toEqual({ full: 830000, offers: 30000, gateways: 0, refunds: 50000, net: 750000 });
    expect(waterfall.full - waterfall.offers - waterfall.gateways - waterfall.refunds).toBe(waterfall.net);
  });

  it("splits money by consultation, gateway, method and offer, and refunds by reason", async () => {
    const out = await call<Revenue>(owner, "insights_revenue");
    expect(out.services).toEqual([
      { key: "career-consultation", paise: 250000, count: 2, refunds: 50000 },
      { key: "kundli-reading", paise: 100000, count: 1, refunds: 0 },
    ]);
    expect(out.gateways).toEqual([{ key: "phonepe", paise: 300000, count: 2 }]);
    expect(out.methods.map((method) => [method.key, method.paise])).toEqual([
      ["other", 400000],
      ["upi", 300000],
      ["cash", 100000],
    ]);
    expect(out.offers).toEqual([{ key: "DIWALI", count: 1, discount: 30000, paise: 150000 }]);
    expect(out.refundReasons).toEqual([{ key: "late cancellation", count: 1, paise: 50000 }]);
  });

  it("refuses the team", async () => {
    await t.asUser(helper);
    await expect(t.db.query(`select public.insights_revenue(${PERIOD}, 'day')`)).rejects.toThrow(/owners only/);
  });
});

describe("consultations", () => {
  it("gives what each consultation really earns, a credit at its plan's price", async () => {
    const out = await call<Consultations>(owner, "insights_consultations");
    expect(out.total).toBe(5);
    expect(out.before).toBe(2);
    expect(out.held).toBe(1);
    expect(out.services).toEqual([
      { slug: "career-consultation", combo: false, bookings: 4, free: 1, credit: 1, paise: 350000, creditPaise: 100000, sessions: 1, sessionsPaise: 70000 },
      { slug: "kundli-reading", combo: false, bookings: 1, free: 0, credit: 0, paise: 100000, creditPaise: 0, sessions: 0, sessionsPaise: 0 },
    ]);
  });

  it("says how bookings were made, with WhatsApp apart from the team", async () => {
    const out = await call<Consultations>(owner, "insights_consultations");
    expect(out.ways).toEqual({ website: 2, whatsapp: 1, team: 0, free: 1, credit: 1 });
    expect(out.series.reduce((sum, point) => sum + point.bookings, 0)).toBe(5);
    expect(out.seriesBefore.reduce((sum, point) => sum + point.bookings, 0)).toBe(2);
    expect(out.heat).toHaveLength(1);
    expect(out.leadDays).not.toBeNull();
  });

  it("has a year at a glance of bookings and money", async () => {
    const out = await call<Consultations>(owner, "insights_consultations");
    expect(out.year.reduce((sum, day) => sum + day.bookings, 0)).toBe(7);
    expect(out.year.reduce((sum, day) => sum + (day.paise ?? 0), 0)).toBe(900000);
    expect(out.yearFrom).toBeTruthy();
  });

  it("gives the team no money", async () => {
    const out = await call<Consultations>(helper, "insights_consultations");
    expect(out.owner).toBe(false);
    expect(out.services.every((service) => service.paise === null && service.creditPaise === null && service.sessionsPaise === null)).toBe(true);
    expect(out.year.every((day) => day.paise === null)).toBe(true);
    expect(out.year.reduce((sum, day) => sum + day.bookings, 0)).toBe(7);
  });
});
