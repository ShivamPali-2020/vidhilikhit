import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261101100000_session_emails.sql`: the sweep claims confirmed sessions
 * due a reminder and completed ones due a review request, each once.
 */
describe("session emails", () => {
  let t: TestDatabase;
  let client: string;

  /** A booking with its time (hours from now) and status set directly, as the backend's secret key can. */
  const booking = async (email: string, startsInHours: number, status: string) => {
    const id = await t.createBooking(email);
    await t.db.query(
      `update public.bookings set status = $2, starts_at = now() + make_interval(mins => $3::int),
              ends_at = now() + make_interval(mins => $3::int + 30) where id = $1`,
      [id, status, Math.round(startsInHours * 60)],
    );
    return id;
  };
  const event = async (id: string, kind: string, hoursAgo: number) => {
    await t.db.query("insert into public.booking_events (booking_id, kind, to_status, created_at) values ($1, $2, 'confirmed', now() - make_interval(mins => $3::int))", [
      id,
      kind,
      hoursAgo * 60,
    ]);
  };
  const remind = async () => (await t.db.query<{ id: string }>("select id from public.claim_reminders('24 hours', '1 hour')")).rows.map((row) => row.id);
  const askReviews = async () => (await t.db.query<{ id: string }>("select id from public.claim_review_requests('3 hours', '7 days', '60 days')")).rows.map((row) => row.id);

  beforeAll(async () => {
    t = await createTestDatabase();
    client = await t.createUser("asha@example.com");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("reminds a confirmed session once, the day before", async () => {
    const due = await booking("asha@example.com", 20, "confirmed");
    await event(due, "confirmed", 72);
    const later = await booking("ravi@example.com", 40, "confirmed");
    const soon = await booking("kiran@example.com", 0.5, "confirmed");
    const waiting = await booking("pooja@example.com", 21, "awaiting_approval");
    await t.asOwner();
    const claimed = await remind();
    expect(claimed).toContain(due);
    expect(claimed).not.toContain(later);
    expect(claimed).not.toContain(soon);
    expect(claimed).not.toContain(waiting);
    expect(await remind()).not.toContain(due);

    // Moved to another time: reminded again for the new one.
    await t.db.query("update public.bookings set starts_at = starts_at + interval '2 hours', ends_at = ends_at + interval '2 hours' where id = $1", [due]);
    expect(await remind()).toContain(due);
  });

  it("doesn't remind a session confirmed or moved within the day (that email just went)", async () => {
    const fresh = await booking("sunil@example.com", 18, "confirmed");
    await event(fresh, "confirmed", 2);
    const moved = await booking("meera@example.com", 16, "confirmed");
    await event(moved, "confirmed", 100);
    await event(moved, "rescheduled", 1);
    await t.asOwner();
    const claimed = await remind();
    expect(claimed).not.toContain(fresh);
    expect(claimed).not.toContain(moved);
  });

  it("asks for a review after a finished session, once per client, unless they reviewed", async () => {
    const done = await booking("anil@example.com", -5, "completed");
    const justNow = await booking("bina@example.com", -1, "completed");
    const old = await booking("chetan@example.com", -24 * 10, "completed");
    const noShow = await booking("divya@example.com", -6, "no_show");
    const reviewed = await booking("esha@example.com", -6, "completed");
    const twiceA = await booking("farah@example.com", -8, "completed");
    const twiceB = await booking("farah@example.com", -30, "completed");
    await t.asOwner();
    await t.db.query("insert into public.reviews (name, text, status, source, email) values ('Esha', 'A very helpful consultation.', 'approved', 'added', 'esha@example.com')");

    const claimed = await askReviews();
    expect(claimed).toContain(done);
    expect(claimed).not.toContain(justNow);
    expect(claimed).not.toContain(old);
    expect(claimed).not.toContain(noShow);
    expect(claimed).not.toContain(reviewed);
    // One of the client's two sessions (the latest), and not the other one later.
    expect(claimed.filter((id) => id === twiceA || id === twiceB)).toEqual([twiceA]);
    expect(await askReviews()).toEqual([]);
  });

  it("are for the backend only", async () => {
    await t.asUser(client);
    await expect(t.db.query("select * from public.claim_reminders('24 hours', '1 hour')")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select * from public.claim_review_requests('3 hours', '7 days', '60 days')")).rejects.toThrow(/permission denied/);
    await t.asAnon();
    await expect(t.db.query("select * from public.claim_reminders('24 hours', '1 hour')")).rejects.toThrow(/permission denied/);
  });
});
