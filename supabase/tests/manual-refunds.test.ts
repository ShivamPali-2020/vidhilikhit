import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

const MIGRATION = join(import.meta.dirname, "..", "migrations", "20261219090000_manual_refunds.sql");
/** The migration's last step: refunds owed before now become refunds still to do. */
const BACKFILL = readFileSync(MIGRATION, "utf8").split("-- Refunds owed before now, never recorded")[1] ?? "";

/**
 * `20261219090000_manual_refunds.sql`: refunds done by hand, refunds still to
 * do by hand (`owed`), refunds of bookings paid directly and of plans, the
 * guard that keeps refunds within what was paid, who reads them, and the
 * past refunds that failed without a record.
 */
describe("refunds by hand", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  let other: string;

  const booking = async (status: string, userId: string | null = null, email = "client@example.com") => {
    const id = await t.createBooking(email, userId);
    await t.db.query("update public.bookings set status = $2 where id = $1", [id, status]);
    return id;
  };
  let orders = 0;
  const payment = async (bookingId: string, amount: number, status = "captured") => {
    orders += 1;
    const { rows } = await t.db.query<{ id: string }>(
      "insert into public.payments (booking_id, provider, provider_order_id, provider_payment_id, amount_paise, status) values ($1, 'phonepe', $2, $3, $4, $5) returning id",
      [bookingId, `order_${orders}`, `pay_${orders}`, amount, status],
    );
    return rows[0]!.id;
  };
  const refundRow = async (fields: Record<string, unknown>) => {
    const keys = Object.keys(fields);
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.refunds (${keys.join(", ")}) values (${keys.map((_, index) => `$${index + 1}`).join(", ")}) returning id`,
      Object.values(fields),
    );
    return rows[0]!.id;
  };
  const owedOf = async (paymentId: string) =>
    (await t.db.query<{ amount_paise: number; reason: string }>("select amount_paise, reason from public.refunds where payment_id = $1 and status = 'owed'", [paymentId])).rows;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    client = await t.createUser("client@example.com");
    other = await t.createUser("other@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', '', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("refunds owed before now", () => {
    it("become refunds still to do by hand, each noted in the booking's history", async () => {
      await t.asOwner();
      // Declined, and the refund never went through (the client was told it was on its way).
      const declined = await booking("declined");
      const declinedPay = await payment(declined, 219900);
      // Cancelled by the client before it was confirmed, charged at once (a gateway that can't hold).
      const released = await booking("cancelled");
      const releasedPay = await payment(released, 150000);
      await t.db.query("insert into public.booking_events (booking_id, kind, from_status, to_status) values ($1, 'cancelled_by_client', 'awaiting_approval', 'cancelled')", [released]);
      // Cancelled late by the client: nothing was owed under the policy.
      const late = await booking("cancelled");
      const latePay = await payment(late, 150000);
      await t.db.query("insert into public.booking_events (booking_id, kind, from_status, to_status) values ($1, 'cancelled_by_client', 'confirmed', 'cancelled')", [late]);
      // A goodwill refund the gateway failed later.
      const failed = await booking("completed");
      const failedPay = await payment(failed, 300000);
      await refundRow({ payment_id: failedPay, booking_id: failed, provider_refund_id: "rf-1", amount_paise: 50000, status: "failed", reason: "owner_refund" });
      // Declined and refunded in full: nothing owed.
      const done = await booking("declined");
      const donePay = await payment(done, 219900);
      await refundRow({ payment_id: donePay, booking_id: done, provider_refund_id: "rf-2", amount_paise: 219900, status: "processed", reason: "declined" });
      // Paid after another session took the time, and the refund never started.
      const raced = await booking("refund_pending");
      const racedPay = await payment(raced, 99900);
      // A held payment the gateway gives back by itself: not a refund.
      const held = await booking("declined");
      const heldPay = await payment(held, 219900, "authorized");

      await t.db.exec(BACKFILL);

      expect(await owedOf(declinedPay)).toEqual([{ amount_paise: 219900, reason: "declined" }]);
      expect(await owedOf(releasedPay)).toEqual([{ amount_paise: 150000, reason: "client_cancelled" }]);
      expect(await owedOf(latePay)).toEqual([]);
      expect(await owedOf(failedPay)).toEqual([{ amount_paise: 50000, reason: "owner_refund" }]);
      expect(await owedOf(donePay)).toEqual([]);
      expect(await owedOf(racedPay)).toEqual([{ amount_paise: 99900, reason: "time_taken" }]);
      expect(await owedOf(heldPay)).toEqual([]);

      const noted = await t.db.query<{ booking_id: string; kind: string; from_status: string; to_status: string }>(
        "select booking_id, kind, from_status, to_status from public.booking_events where kind = 'refund_owed' order by booking_id",
      );
      expect(noted.rows.map((row) => row.booking_id).sort()).toEqual([declined, released, failed, raced].sort());
      expect(noted.rows.every((row) => row.from_status === row.to_status)).toBe(true);
      // Every refund names its booking.
      expect((await t.db.query("select id from public.refunds where booking_id is null and subscription_id is null")).rows).toEqual([]);
    });
  });

  describe("their shape", () => {
    it("allows one refund still to do per payment, only by hand and only for an online payment", async () => {
      await t.asOwner();
      const id = await booking("confirmed");
      const pay = await payment(id, 500000);
      await refundRow({ payment_id: pay, booking_id: id, amount_paise: 100000, status: "owed", reason: "declined", by_hand: true });
      await expect(refundRow({ payment_id: pay, booking_id: id, amount_paise: 100000, status: "owed", reason: "declined", by_hand: true })).rejects.toThrow(/refunds_one_owed/);
      const direct = await booking("confirmed");
      await expect(refundRow({ booking_id: direct, amount_paise: 1000, status: "owed", reason: "declined", by_hand: true })).rejects.toThrow(/refunds_owed_online/);
      await expect(refundRow({ payment_id: pay, booking_id: id, amount_paise: 1000, status: "owed", reason: "declined" })).rejects.toThrow(/refunds_owed_online/);
    });

    it("needs a day for a refund done by hand, a known way back, and a short reference", async () => {
      await t.asOwner();
      const id = await booking("completed");
      const pay = await payment(id, 500000);
      const base = { payment_id: pay, booking_id: id, amount_paise: 1000, status: "processed", reason: "owner_refund", by_hand: true };
      await expect(refundRow(base)).rejects.toThrow(/refunds_by_hand_day/);
      await expect(refundRow({ ...base, refunded_on: "2026-12-15", via: "cheque" })).rejects.toThrow(/refunds_via_check/);
      await expect(refundRow({ ...base, refunded_on: "2026-12-15", reference: "" })).rejects.toThrow(/refunds_reference_check/);
      await expect(refundRow({ ...base, refunded_on: "2026-12-15", reference: "x".repeat(101) })).rejects.toThrow(/refunds_reference_check/);
      await expect(refundRow({ ...base, status: "pending", refunded_on: "2026-12-15" })).rejects.toThrow(/refunds_by_hand_state/);
      await expect(refundRow({ ...base, refunded_on: "2026-12-15", owed_paise: 2000 })).rejects.toThrow(/refunds_owed_paise_check/);
      await refundRow({ ...base, refunded_on: "2026-12-15", via: "gateway", reference: "T2412151234", note: "Sorry for the trouble", by_name: "Siddhesh" });
    });

    it("is for a booking or a plan, never both, and a gateway refund needs its payment", async () => {
      await t.asOwner();
      const id = await booking("completed");
      const { rows } = await t.db.query<{ id: string }>(
        `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
         values ('client@example.com', 'Client', '{"name":{"en":"Gold"},"lines":[]}', now(), now() + interval '90 days', 'assigned', 'outside', 500000) returning id`,
      );
      const plan = rows[0]!.id;
      const day = { status: "processed", reason: "plan_refund", by_hand: true, refunded_on: "2026-12-15" };
      await expect(refundRow({ booking_id: id, subscription_id: plan, amount_paise: 1000, ...day })).rejects.toThrow(/refunds_one_target/);
      await expect(refundRow({ amount_paise: 1000, ...day })).rejects.toThrow(/refunds_one_target/);
      await expect(refundRow({ booking_id: id, amount_paise: 1000, status: "pending", reason: "owner_refund" })).rejects.toThrow(/refunds_gateway_has_payment/);
    });
  });

  describe("never more back than was paid", () => {
    it("counts what's owed, on its way and refunded against an online payment", async () => {
      await t.asOwner();
      const id = await booking("completed");
      const pay = await payment(id, 500000);
      await refundRow({ payment_id: pay, booking_id: id, amount_paise: 200000, status: "owed", reason: "declined", by_hand: true });
      await refundRow({ payment_id: pay, booking_id: id, provider_refund_id: "rf-g1", amount_paise: 200000, status: "pending", reason: "owner_refund" });
      await expect(
        refundRow({ payment_id: pay, booking_id: id, amount_paise: 100001, status: "processed", reason: "owner_refund", by_hand: true, refunded_on: "2026-12-15" }),
      ).rejects.toThrow(/refund_too_much/);
      // Failed refunds gave nothing back.
      await refundRow({ payment_id: pay, booking_id: id, provider_refund_id: "rf-g2", amount_paise: 400000, status: "failed", reason: "owner_refund" });
      const last = await refundRow({ payment_id: pay, booking_id: id, amount_paise: 100000, status: "processed", reason: "owner_refund", by_hand: true, refunded_on: "2026-12-15" });
      // Raising one past what was paid is refused too.
      await expect(t.db.query("update public.refunds set amount_paise = 100001 where id = $1", [last])).rejects.toThrow(/refund_too_much/);
      // A failed refund coming back to life is checked as well.
      await expect(t.db.query("update public.refunds set status = 'processed' where provider_refund_id = 'rf-g2'")).rejects.toThrow(/refund_too_much/);
    });

    it("holds for a booking paid directly and for a plan", async () => {
      await t.asOwner();
      const direct = await booking("completed");
      await t.db.query("update public.bookings set paid_by = 'outside', amount_paise = 300000 where id = $1", [direct]);
      const day = { status: "processed", by_hand: true, refunded_on: "2026-12-15" };
      await refundRow({ booking_id: direct, amount_paise: 200000, reason: "owner_refund", via: "upi", ...day });
      await expect(refundRow({ booking_id: direct, amount_paise: 100001, reason: "owner_refund", ...day })).rejects.toThrow(/refund_too_much/);
      const { rows } = await t.db.query<{ id: string }>(
        `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
         values ('client@example.com', 'Client', '{"name":{"en":"Gold"},"lines":[]}', now(), now() + interval '90 days', 'assigned', 'outside', 500000) returning id`,
      );
      const plan = rows[0]!.id;
      await refundRow({ subscription_id: plan, amount_paise: 500000, reason: "plan_refund", ...day });
      await expect(refundRow({ subscription_id: plan, amount_paise: 100, reason: "plan_refund", ...day })).rejects.toThrow(/refund_too_much/);
    });
  });

  describe("who reads them", () => {
    let mine: string;
    let theirs: string;
    let myPlan: string;

    beforeAll(async () => {
      await t.asOwner();
      const day = { status: "processed", by_hand: true, refunded_on: "2026-12-15", reason: "owner_refund" };
      const ownBooking = await booking("completed", client);
      await t.db.query("update public.bookings set paid_by = 'outside', amount_paise = 300000 where id = $1", [ownBooking]);
      mine = await refundRow({ booking_id: ownBooking, amount_paise: 100000, via: "upi", ...day });
      const otherBooking = await booking("completed", other, "other@example.com");
      await t.db.query("update public.bookings set paid_by = 'outside', amount_paise = 300000 where id = $1", [otherBooking]);
      theirs = await refundRow({ booking_id: otherBooking, amount_paise: 100000, ...day });
      const { rows } = await t.db.query<{ id: string }>(
        `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
         values ('client@example.com', 'Client', '{"name":{"en":"Gold"},"lines":[]}', now(), now() + interval '90 days', 'assigned', 'outside', 900000) returning id`,
      );
      myPlan = await refundRow({ subscription_id: rows[0]!.id, amount_paise: 100000, ...day, reason: "plan_refund" });
    });

    it("shows a client the refunds of their own bookings and plans", async () => {
      await t.asUser(client);
      const ids = (await t.db.query<{ id: string }>("select id from public.refunds where id = any($1::uuid[])", [[mine, theirs, myPlan]])).rows.map((row) => row.id);
      expect(ids.sort()).toEqual([mine, myPlan].sort());
    });

    it("shows owners every refund and the team none", async () => {
      await t.asUser(owner);
      expect((await t.db.query("select id from public.refunds where id = any($1::uuid[])", [[mine, theirs, myPlan]])).rows).toHaveLength(3);
      await t.asUser(team);
      expect((await t.db.query("select id from public.refunds")).rows).toEqual([]);
    });

    it("never lets the website write them", async () => {
      await t.asUser(owner);
      await expect(t.db.query("update public.refunds set note = 'x' where id = $1", [mine])).rejects.toThrow(/permission denied/);
      await t.asAnon();
      await expect(t.db.query("select id from public.refunds")).rejects.toThrow(/permission denied/);
    });
  });

  it("records a plan's refunds in its history", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
       values ('client@example.com', 'Client', '{"name":{"en":"Gold"},"lines":[]}', now(), now() + interval '90 days', 'assigned', 'outside', 500000) returning id`,
    );
    for (const kind of ["refunded", "refund_changed", "refund_removed"]) {
      await t.db.query("insert into public.subscription_events (subscription_id, kind, note, by_name) values ($1, $2, '₹1,000', 'Siddhesh')", [rows[0]!.id, kind]);
    }
    await expect(t.db.query("insert into public.subscription_events (subscription_id, kind) values ($1, 'refund_lost')", [rows[0]!.id])).rejects.toThrow(/subscription_events_kind_check/);
  });

  it("keeps the history steps about refunds by hand (amounts, reasons) for owners", async () => {
    await t.asOwner();
    const id = await booking("refund_pending", client);
    for (const kind of ["refund_owed", "refund_by_hand", "refund_by_hand_changed", "refund_by_hand_removed", "refund_not_owed", "declined"]) {
      await t.db.query("insert into public.booking_events (booking_id, kind, note) values ($1, $2, '₹1,000')", [id, kind]);
    }
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.client_subscriptions (email, contact_name, snapshot, starts_at, ends_at, source, paid_by, amount_paise)
       values ('client@example.com', 'Client', '{"name":{"en":"Gold"},"lines":[]}', now(), now() + interval '90 days', 'assigned', 'outside', 500000) returning id`,
    );
    const plan = rows[0]!.id;
    for (const kind of ["granted", "refunded", "refund_changed", "refund_removed"]) {
      await t.db.query("insert into public.subscription_events (subscription_id, kind) values ($1, $2)", [plan, kind]);
    }
    const bookingKinds = async () => (await t.db.query<{ kind: string }>("select kind from public.booking_events where booking_id = $1", [id])).rows.map((row) => row.kind);
    const planKinds = async () => (await t.db.query<{ kind: string }>("select kind from public.subscription_events where subscription_id = $1", [plan])).rows.map((row) => row.kind);

    await t.asUser(owner);
    expect(await bookingKinds()).toHaveLength(6);
    expect(await planKinds()).toHaveLength(4);
    await t.asUser(team);
    expect(await bookingKinds()).toEqual(["declined"]);
    expect(await planKinds()).toEqual(["granted"]);
    await t.asUser(client);
    expect(await bookingKinds()).toEqual(["declined"]);
  });

  it("fills a gateway refund's booking from its payment", async () => {
    await t.asOwner();
    const id = await booking("confirmed");
    const paid = await payment(id, 200000);
    const refund = await refundRow({ payment_id: paid, provider_refund_id: "rfnd_fill", amount_paise: 50000, status: "pending", reason: "owner_refund" });
    expect((await t.db.query<{ booking_id: string }>("select booking_id from public.refunds where id = $1", [refund])).rows[0]?.booking_id).toBe(id);
  });
});
