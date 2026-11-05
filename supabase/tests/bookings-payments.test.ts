import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261031100000_bookings_payments.sql` and `20261031150000_booking_requests.sql`: no overlapping
 * confirmed sessions, payments, refunds, the Google connection and the backend's functions.
 */
describe("bookings and payments", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  /** A booking at a fixed time, as the backend makes it (status held unless given). */
  const book = async (start: string, minutes: number, options: { gap?: number; status?: string; userId?: string | null } = {}) => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string; busy_until: string }>(
      `insert into public.bookings (service_slug, starts_at, ends_at, gap_minutes, status, contact_name, contact_email, amount_paise, user_id, hold_expires_at)
       values ('career-consultation', $1::timestamptz, $1::timestamptz + make_interval(mins => $2), $3, $4, 'Client', 'client@example.com', 329900, $5, now() + interval '10 minutes')
       returning id, busy_until`,
      [start, minutes, options.gap ?? 10, options.status ?? "held", options.userId ?? null],
    );
    const row = rows[0];
    if (!row) throw new Error("no booking");
    return row;
  };

  const statusOf = async (id: string) => {
    await t.asOwner();
    return (await t.db.query<{ status: string }>("select status from public.bookings where id = $1", [id])).rows[0]?.status;
  };

  describe("overlaps", () => {
    it("keeps the gap after each booking", async () => {
      const { busy_until } = await book("2030-01-07T04:30:00Z", 25);
      expect(new Date(busy_until).toISOString()).toBe("2030-01-07T05:05:00.000Z");
    });

    it("refuses a second confirmed session in the same time, gap included", async () => {
      const confirmed = { status: "confirmed" };
      await book("2030-01-08T04:30:00Z", 25, confirmed); // 10:00–10:25 IST, free again at 10:35
      await expect(book("2030-01-08T05:00:00Z", 25, confirmed)).rejects.toThrow(/bookings_no_overlap/); // 10:30
      await expect(book("2030-01-08T04:00:00Z", 25, confirmed)).rejects.toThrow(/bookings_no_overlap/); // 9:30, its gap runs to 10:05
      await book("2030-01-08T05:30:00Z", 25, confirmed); // 11:00 is fine
    });

    it("lets several clients request the same time; only one can be confirmed", async () => {
      await book("2030-01-09T04:30:00Z", 25);
      await book("2030-01-09T04:30:00Z", 25, { status: "awaiting_approval" });
      await book("2030-01-09T04:30:00Z", 25, { status: "awaiting_approval" });
      await book("2030-01-09T04:30:00Z", 25, { status: "confirmed" });
      await book("2030-01-09T04:30:00Z", 25, { status: "awaiting_approval" }); // still welcome as a request
      await expect(book("2030-01-09T04:30:00Z", 25, { status: "confirmed" })).rejects.toThrow(/bookings_no_overlap/);
    });
  });

  describe("move_booking", () => {
    const move = (id: string, from: string[], to: string, patch: object = {}) =>
      t.db.query<{ status: string; confirm_by: string | null; hold_expires_at: string | null; meet_url: string | null }>(
        "select * from public.move_booking($1, $2::public.booking_status[], $3, 'test', 'note', $4)",
        [id, `{${from.join(",")}}`, to, JSON.stringify(patch)],
      );

    it("moves a booking only from the expected status, and records it", async () => {
      const { id } = await book("2030-02-01T04:30:00Z", 25);
      await t.asOwner();
      const moved = await move(id, ["held"], "awaiting_approval", { confirm_by: "2030-01-31T12:00:00Z" });
      expect(moved.rows[0]).toMatchObject({ status: "awaiting_approval", hold_expires_at: null });
      expect(new Date(moved.rows[0]?.confirm_by ?? "").toISOString()).toBe("2030-01-31T12:00:00.000Z");

      // Already moved: a second try (say, the webhook after the page) changes nothing.
      expect((await move(id, ["held"], "awaiting_approval")).rows).toEqual([]);

      const confirmed = await move(id, ["awaiting_approval"], "confirmed", { meet_url: "https://meet.google.com/abc-defg-hij" });
      expect(confirmed.rows[0]).toMatchObject({ status: "confirmed", confirm_by: null, meet_url: "https://meet.google.com/abc-defg-hij" });

      const history = await t.db.query("select kind, from_status, to_status, note from public.booking_events where booking_id = $1 order by id", [id]);
      expect(history.rows).toEqual([
        { kind: "test", from_status: "held", to_status: "awaiting_approval", note: "note" },
        { kind: "test", from_status: "awaiting_approval", to_status: "confirmed", note: "note" },
      ]);
    });

    it("brings back an expired booking as a request even when the time is taken, but won't confirm it there", async () => {
      const { id } = await book("2030-02-02T04:30:00Z", 25, { status: "expired" });
      await book("2030-02-02T04:30:00Z", 25, { status: "confirmed" });
      await t.asOwner();
      expect((await move(id, ["expired"], "awaiting_approval")).rows[0]?.status).toBe("awaiting_approval");
      await expect(move(id, ["awaiting_approval"], "confirmed")).rejects.toThrow(/bookings_no_overlap/);
    });

    it("changes a booking's time (confirming at another time, rescheduling), gap kept, never onto a confirmed session", async () => {
      const { id } = await book("2030-02-04T04:30:00Z", 25, { status: "awaiting_approval" });
      await book("2030-02-04T06:30:00Z", 25, { status: "confirmed" }); // 12:00 IST is taken
      await t.asOwner();
      const atNoon = { starts_at: "2030-02-04T06:30:00Z", ends_at: "2030-02-04T06:55:00Z" };
      await expect(move(id, ["awaiting_approval"], "confirmed", atNoon)).rejects.toThrow(/bookings_no_overlap/);

      const moved = await t.db.query<{ status: string; starts_at: string; busy_until: string }>(
        "select status, starts_at, busy_until from public.move_booking($1, '{awaiting_approval}', 'confirmed', 'confirmed', null, $2)",
        [id, JSON.stringify({ starts_at: "2030-02-04T05:30:00Z", ends_at: "2030-02-04T05:55:00Z" })],
      );
      expect(moved.rows[0]?.status).toBe("confirmed");
      expect(new Date(moved.rows[0]?.starts_at ?? "").toISOString()).toBe("2030-02-04T05:30:00.000Z");
      expect(new Date(moved.rows[0]?.busy_until ?? "").toISOString()).toBe("2030-02-04T06:05:00.000Z");

      // Rescheduling a confirmed session keeps its status and records the change.
      const later = await move(id, ["confirmed"], "confirmed", { starts_at: "2030-02-04T11:30:00Z", ends_at: "2030-02-04T11:55:00Z" });
      expect(later.rows[0]?.status).toBe("confirmed");
      const kinds = await t.db.query("select from_status, to_status from public.booking_events where booking_id = $1 order by id", [id]);
      expect(kinds.rows.at(-1)).toEqual({ from_status: "confirmed", to_status: "confirmed" });
    });

    it("can't be called from the website", async () => {
      const { id } = await book("2030-02-03T04:30:00Z", 25);
      const user = await t.createUser("sneaky@example.com");
      await t.asUser(user);
      await expect(move(id, ["held"], "confirmed")).rejects.toThrow(/permission denied/);
      await t.asAnon();
      await expect(t.db.query("select public.expire_stale_holds()")).rejects.toThrow(/permission denied/);
      expect(await statusOf(id)).toBe("held");
    });
  });

  describe("the sweep's functions", () => {
    it("frees times whose hold ran out", async () => {
      const { id: stale } = await book("2030-03-01T04:30:00Z", 25);
      const { id: fresh } = await book("2030-03-01T06:30:00Z", 25);
      await t.asOwner();
      await t.db.query("update public.bookings set hold_expires_at = now() - interval '1 minute' where id = $1", [stale]);
      const { rows } = await t.db.query<{ expire_stale_holds: number }>("select public.expire_stale_holds()");
      expect(rows[0]?.expire_stale_holds).toBeGreaterThanOrEqual(1);
      expect(await statusOf(stale)).toBe("expired");
      expect(await statusOf(fresh)).toBe("held");
    });

    it("marks confirmed sessions completed an hour after they end", async () => {
      await t.asOwner();
      const { rows } = await t.db.query<{ id: string }>(
        `insert into public.bookings (service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ('career-consultation', now() - interval '3 hours', now() - interval '2 hours 35 minutes', 'confirmed', 'Client', 'c@example.com', 329900)
         returning id`,
      );
      await t.db.query("select public.complete_past_bookings()");
      expect(await statusOf(rows[0]?.id ?? "")).toBe("completed");
    });
  });

  describe("payments and refunds", () => {
    const addPayment = async (bookingId: string, order: string) => {
      await t.asOwner();
      const { rows } = await t.db.query<{ id: string }>(
        "insert into public.payments (booking_id, provider_order_id, amount_paise, status) values ($1, $2, 329900, 'captured') returning id",
        [bookingId, order],
      );
      const id = rows[0]?.id ?? "";
      await t.db.query("insert into public.refunds (payment_id, amount_paise, reason) values ($1, 164950, 'late cancellation')", [id]);
      return id;
    };

    it("shows a client their own payments and refunds, admins everyone's, and nobody else", async () => {
      const meera = await t.createUser("meera@example.com");
      const arjun = await t.createUser("arjun@example.com");
      await t.asOwner();
      await t.db.query("insert into public.admin_emails (email, is_owner) values ('owner@example.com', true)");
      const owner = await t.createUser("owner@example.com");

      const { id: booking } = await book("2030-04-01T04:30:00Z", 25, { userId: meera, status: "confirmed" });
      await addPayment(booking, "order_meera");

      await t.asUser(meera);
      expect((await t.db.query("select provider_order_id from public.payments")).rows).toEqual([{ provider_order_id: "order_meera" }]);
      expect((await t.db.query("select amount_paise from public.refunds")).rows).toEqual([{ amount_paise: 164950 }]);

      await t.asUser(arjun);
      expect((await t.db.query("select 1 from public.payments")).rows).toEqual([]);
      expect((await t.db.query("select 1 from public.refunds")).rows).toEqual([]);

      await t.asUser(owner);
      expect((await t.db.query("select 1 from public.payments where provider_order_id = 'order_meera'")).rows).toHaveLength(1);
    });

    it("can't be written from the website, even by the client", async () => {
      const ravi = await t.createUser("ravi@example.com");
      const { id: booking } = await book("2030-04-02T04:30:00Z", 25, { userId: ravi, status: "confirmed" });
      const payment = await addPayment(booking, "order_ravi");
      await t.asUser(ravi);
      await expect(t.db.query("update public.payments set status = 'refunded' where id = $1", [payment])).rejects.toThrow(/permission denied/);
      await expect(
        t.db.query("insert into public.refunds (payment_id, amount_paise) values ($1, 100)", [payment]),
      ).rejects.toThrow(/permission denied/);
      await t.asAnon();
      await expect(t.db.query("select * from public.payments")).rejects.toThrow(/permission denied/);
    });

    it("never refunds more than was paid", async () => {
      const { id: booking } = await book("2030-04-03T04:30:00Z", 25, { status: "confirmed" });
      await t.asOwner();
      await expect(
        t.db.query("insert into public.payments (booking_id, provider_order_id, amount_paise, refunded_paise) values ($1, 'order_x', 1000, 2000)", [booking]),
      ).rejects.toThrow(/check constraint/);
    });
  });

  describe("google_connection", () => {
    it("is hidden from everyone but the backend, admins included", async () => {
      await t.asOwner();
      await t.db.query("insert into public.google_connection (email, refresh_token) values ('calendar@example.com', 'ciphertext')");
      await t.db.query("insert into public.admin_emails (email) values ('helper2@example.com') on conflict do nothing");
      const admin = await t.createUser("helper2@example.com");
      await t.asUser(admin);
      await expect(t.db.query("select * from public.google_connection")).rejects.toThrow(/permission denied/);
      await t.asAnon();
      await expect(t.db.query("select * from public.google_connection")).rejects.toThrow(/permission denied/);
    });

    it("holds one connection at most", async () => {
      await t.asOwner();
      await expect(
        t.db.query("insert into public.google_connection (email, refresh_token) values ('second@example.com', 'x')"),
      ).rejects.toThrow(/duplicate key/);
    });
  });
});
