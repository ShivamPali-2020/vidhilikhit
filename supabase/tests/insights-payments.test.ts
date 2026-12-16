import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261229090000_insights_payments.sql`: Payments in the command centre's
 * style. Each gateway and method has its payments that went through beside
 * its failed tries (its own failure rate), the period before comes back per
 * bucket for the ghost line, and the team's own tests are left out of every
 * number and of the list of who had trouble paying.
 */

let t: TestDatabase;
let helper: string;
let ids = 0;

type Payments = {
  now: { errors: number; dropped: number; notOpened: number; paid: number };
  before: { errors: number; dropped: number; notOpened: number; paid: number };
  series: { bucket: string; errors: number; dropped: number; notOpened: number }[];
  seriesBefore: { bucket: string; problems: number }[];
  categories: { key: string; count: number }[];
  gateways: { key: string; errors: number; dropped: number; notOpened: number; paid: number }[];
  methods: { key: string; count: number; paid: number }[];
  tries: { one: number; two: number; more: number };
};

/** A failed try (`kind`) for a booking, `at` an SQL timestamp. */
const failed = async (bookingId: string, email: string, options: { kind?: string; provider?: string; method?: string | null; at?: string } = {}) => {
  await t.asOwner();
  ids += 1;
  await t.db.query(
    `insert into public.payment_failures (kind, booking_id, email, provider, attempt, method, category, at)
     values ($1, $2, $3, $4, $5, $6, $7, ${options.at ?? "now() - interval '2 hours'"})`,
    [options.kind ?? "error", bookingId, email, options.provider ?? "phonepe", `try-${ids}`, options.method ?? "upi", options.kind === "not_opened" ? "not_opened" : "declined"],
  );
};

/** A payment that went through for a booking. */
const paid = async (bookingId: string, provider: string, method: string) => {
  await t.asOwner();
  ids += 1;
  await t.db.query(
    "insert into public.payments (booking_id, provider, provider_order_id, amount_paise, status, method, captured_at) values ($1, $2, $3, 150000, 'captured', $4, now() - interval '1 hour')",
    [bookingId, provider, `order-${ids}`, method],
  );
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";

const payments = async (user: string) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: Payments }>(`select public.insights_payments(${PERIOD}, 'day') as out`);
  return rows[0]!.out;
};

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // Asha: two failed UPI tries at PhonePe, then paid by UPI.
  const asha = await t.createBooking("asha@example.com");
  await failed(asha, "asha@example.com");
  await failed(asha, "asha@example.com");
  await paid(asha, "phonepe", "UPI");
  // Ravi: paid by card at Cashfree first time.
  const ravi = await t.createBooking("ravi@example.com");
  await paid(ravi, "cashfree", "card");
  // Meera: the Cashfree window didn't open, and she never paid.
  const meera = await t.createBooking("meera@example.com");
  await failed(meera, "meera@example.com", { kind: "not_opened", provider: "cashfree", method: null });
  // The period before: one closed window.
  const earlier = await t.createBooking("old@example.com");
  await failed(earlier, "old@example.com", { kind: "dropped", at: "now() - interval '40 days'" });
  // The team's own test: a failed try and a payment, both left out.
  const test = await t.createBooking("helper@example.com");
  await failed(test, "helper@example.com", { provider: "razorpay", method: "card" });
  await paid(test, "razorpay", "card");
});

afterAll(async () => {
  await t.db.close();
});

describe("insights payments", () => {
  it("leaves the team's own tests out of the counts, the rates and how many tries it took", async () => {
    const out = await payments(helper);
    expect(out.now).toEqual({ errors: 2, dropped: 0, notOpened: 1, paid: 2 });
    expect(out.before).toEqual({ errors: 0, dropped: 1, notOpened: 0, paid: 0 });
    expect(out.gateways.map((gateway) => gateway.key)).not.toContain("razorpay");
    expect(out.tries).toEqual({ one: 1, two: 0, more: 1 });
  });

  it("gives each gateway and method its payments that went through beside its problems", async () => {
    const out = await payments(helper);
    expect(out.gateways).toEqual([
      { key: "phonepe", errors: 2, dropped: 0, notOpened: 0, paid: 1 },
      { key: "cashfree", errors: 0, dropped: 0, notOpened: 1, paid: 1 },
    ]);
    // Methods are matched lower-case ("UPI" from the gateway is "upi").
    expect(out.methods).toEqual([
      { key: "upi", count: 2, paid: 1 },
      { key: "card", count: 0, paid: 1 },
    ]);
  });

  it("gives the period before per bucket, for the ghost line", async () => {
    const out = await payments(helper);
    expect(out.seriesBefore).toHaveLength(1);
    expect(out.seriesBefore[0]!.problems).toBe(1);
    expect(out.series.reduce((sum, row) => sum + row.errors + row.dropped + row.notOpened, 0)).toBe(3);
  });

  it("leaves the team's own tests out of who had trouble paying", async () => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; rows: { email: string }[] } }>(
      "select public.insights_payment_problems(now() - interval '30 days', now() + interval '1 minute', 'all', 20, 0) as out",
    );
    expect(rows[0]!.out.total).toBe(2);
    expect(rows[0]!.out.rows.map((row) => row.email).sort()).toEqual(["asha@example.com", "meera@example.com"]);
  });
});
