import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261116100000_account_bookings_pagination.sql`: signed-in customer's
 * summary (`my_bookings_summary`) and server-side paged bookings list
 * (`my_bookings_page`, 10 per page).
 */
describe("account bookings pagination", () => {
  let t: TestDatabase;
  let alice = "";
  let bob = "";
  let spotlightId = "";
  let notesBookingId = "";

  const rows = async <T>(sql: string, params: unknown[] = []) => (await t.db.query<T>(sql, params)).rows;
  const one = async <T>(sql: string, params: unknown[] = []) => (await rows<T>(sql, params))[0] as T;

  beforeAll(async () => {
    t = await createTestDatabase();
    alice = await t.createUser("alice@example.com");
    bob = await t.createUser("bob@example.com");

    await t.asOwner();
    // 13 future upcoming bookings for Alice (earliest = i=1)
    const upcomingIds: string[] = [];
    for (let i = 1; i <= 13; i++) {
      const { id } = await one<{ id: string }>(
        `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ($1, 'career-consultation', now() + make_interval(days => $2), now() + make_interval(days => $2, mins => 30), 'confirmed', 'Alice', 'alice@example.com', 100000)
         returning id`,
        [alice, i],
      );
      upcomingIds.push(id);
    }
    spotlightId = upcomingIds[0]!;

    // 2 past completed bookings (oldest 400 days ago), latest with session notes
    await t.db.query(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
       values ($1, 'match-making', now() - interval '400 days', now() - interval '400 days' + interval '30 minutes', 'completed', 'Alice', 'alice@example.com', 150000)`,
      [alice],
    );
    notesBookingId = (
      await one<{ id: string }>(
        `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ($1, 'match-making', now() - interval '5 days', now() - interval '5 days' + interval '30 minutes', 'completed', 'Alice', 'alice@example.com', 150000)
         returning id`,
        [alice],
      )
    ).id;
    await t.db.query("insert into public.session_notes (booking_id, body) values ($1, 'Here are your chart notes.')", [notesBookingId]);

    // 1 past cancelled booking
    await t.db.query(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
       values ($1, 'prasna-analysis', now() - interval '10 days', now() - interval '10 days' + interval '30 minutes', 'cancelled', 'Alice', 'alice@example.com', 50000)`,
      [alice],
    );

    // 1 booking for Bob at a non-overlapping future slot (must stay invisible to Alice)
    await t.db.query(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
       values ($1, 'career-consultation', now() + interval '20 days', now() + interval '20 days 30 minutes', 'confirmed', 'Bob', 'bob@example.com', 100000)`,
      [bob],
    );
  }, 120_000);

  afterAll(async () => {
    await t.db.close();
  });

  it("rejects anonymous callers and isolates each customer's own summary and pages", async () => {
    await t.asAnon();
    await expect(t.db.query("select * from public.my_bookings_summary()")).rejects.toThrow(/permission denied|not signed in/);
    await expect(t.db.query("select * from public.my_bookings_page('all', 10, 0)")).rejects.toThrow(/permission denied|not signed in/);

    await t.asUser(bob);
    const bobSummary = await one<{ upcoming: number; total: number }>("select upcoming, total from public.my_bookings_summary()");
    expect(bobSummary).toEqual({ upcoming: 1, total: 1 });

    await t.asUser(alice);
    const summary = await one<{
      upcoming: number;
      completed: number;
      past: number;
      total: number;
      held_sessions: number;
      spotlight_id: string | null;
      latest_notes_id: string | null;
    }>("select upcoming, completed, past, total, held_sessions, spotlight_id, latest_notes_id from public.my_bookings_summary()");
    expect(summary).toEqual({
      upcoming: 13,
      completed: 2,
      past: 1,
      total: 16,
      held_sessions: 2,
      spotlight_id: spotlightId,
      latest_notes_id: notesBookingId,
    });
  });

  it("pages 10 items at a time with ordering and spotlight exclusion", async () => {
    await t.asUser(alice);

    // Upcoming with spotlight excluded: 12 remaining rows (10 on page 1, 2 on page 2), ordered soonest first
    const up1 = await rows<{ id: string; starts_at: string; total: number }>(
      "select id, starts_at, total from public.my_bookings_page('upcoming', 10, 0, $1)",
      [spotlightId],
    );
    const up2 = await rows<{ id: string; starts_at: string; total: number }>(
      "select id, starts_at, total from public.my_bookings_page('upcoming', 10, 10, $1)",
      [spotlightId],
    );
    expect(up1).toHaveLength(10);
    expect(up2).toHaveLength(2);
    expect(Number(up1[0]?.total)).toBe(12);
    expect([...up1, ...up2].some((row) => row.id === spotlightId)).toBe(false);
    const upTimes = [...up1, ...up2].map((row) => new Date(row.starts_at).getTime());
    expect(upTimes).toEqual([...upTimes].sort((a, b) => a - b));

    // All bookings: 16 rows (10 on page 1, 6 on page 2), upcoming first (soonest), then history (newest first)
    const all1 = await rows<{ id: string; starts_at: string; total: number }>("select id, starts_at, total from public.my_bookings_page('all', 10, 0)");
    const all2 = await rows<{ id: string; starts_at: string; total: number }>("select id, starts_at, total from public.my_bookings_page('all', 10, 10)");
    expect(all1).toHaveLength(10);
    expect(all2).toHaveLength(6);
    expect(Number(all1[0]?.total)).toBe(16);
    expect(new Set([...all1, ...all2].map((row) => row.id)).size).toBe(16);
    const allRows = [...all1, ...all2];
    expect(allRows[0]?.id).toBe(spotlightId); // soonest upcoming leads the All tab
    const allTimes = allRows.map((row) => new Date(row.starts_at).getTime());
    const nowMs = Date.now();
    const futureTimes = allTimes.filter((time) => time > nowMs);
    const pastTimes = allTimes.filter((time) => time <= nowMs);
    expect(futureTimes).toHaveLength(13);
    expect(pastTimes).toHaveLength(3);
    // Upcoming block first, ascending; then history, descending.
    expect(allTimes).toEqual([...futureTimes, ...pastTimes]);
    expect(futureTimes).toEqual([...futureTimes].sort((a, b) => a - b));
    expect(pastTimes).toEqual([...pastTimes].sort((a, b) => b - a));

    // Completed & past filters
    const completed = await rows<{ id: string }>("select id from public.my_bookings_page('completed', 10, 0)");
    expect(completed).toHaveLength(2);
    expect(completed[0]?.id).toBe(notesBookingId);
    const past = await rows<{ id: string }>("select id from public.my_bookings_page('past', 10, 0)");
    expect(past).toHaveLength(1);
  });

  it("counts confirmed-and-over sessions as held, with first_held_at and latest_id", async () => {
    const carol = await t.createUser("carol@example.com");
    await t.asOwner();

    // +25 days stays in the future and clear of Alice (+1..+13) and Bob (+20) for bookings_no_overlap.
    const b1 = (
      await one<{ id: string }>(
        `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ($1, 'career-consultation', now() + interval '25 days', now() + interval '25 days 30 minutes', 'confirmed', 'Carol', 'carol@example.com', 100000)
         returning id`,
        [carol],
      )
    ).id;
    const b2 = (
      await one<{ id: string }>(
        `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ($1, 'career-consultation', now() - interval '2 hours', now() - interval '90 minutes', 'confirmed', 'Carol', 'carol@example.com', 100000)
         returning id`,
        [carol],
      )
    ).id;
    const b3 = await one<{ id: string; ends_at: string }>(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
       values ($1, 'match-making', now() - interval '30 days', now() - interval '30 days' + interval '30 minutes', 'completed', 'Carol', 'carol@example.com', 150000)
       returning id, ends_at`,
      [carol],
    );

    await t.asUser(carol);
    const summary = await one<{
      upcoming: number;
      completed: number;
      past: number;
      total: number;
      held_sessions: number;
      first_held_at: string | null;
      spotlight_id: string | null;
      latest_id: string | null;
      latest_notes_id: string | null;
    }>("select upcoming, completed, past, total, held_sessions, first_held_at, spotlight_id, latest_id, latest_notes_id from public.my_bookings_summary()");

    expect(summary).toMatchObject({
      upcoming: 1,
      completed: 2,
      past: 0,
      total: 3,
      held_sessions: 2,
      spotlight_id: b1,
      latest_id: b1,
      latest_notes_id: null,
    });
    expect(new Date(summary.first_held_at ?? "").getTime()).toBe(new Date(b3.ends_at).getTime());

    const completed = await rows<{ id: string }>("select id from public.my_bookings_page('completed', 10, 0)");
    expect(completed).toHaveLength(2);
    expect(completed[0]?.id).toBe(b2);

    const past = await rows<{ id: string }>("select id from public.my_bookings_page('past', 10, 0)");
    expect(past).toHaveLength(0);
  });

  it("treats a files-only note (empty body) as notes and ignores an empty note", async () => {
    const dave = await t.createUser("dave@example.com");
    await t.asOwner();

    const b4 = (
      await one<{ id: string }>(
        `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ($1, 'match-making', now() - interval '7 days', now() - interval '7 days' + interval '30 minutes', 'completed', 'Dave', 'dave@example.com', 150000)
         returning id`,
        [dave],
      )
    ).id;
    await t.db.query(
      `insert into public.session_notes (booking_id, body, files)
       values ($1, '', '[{"name":"chart.pdf","size":1000,"sent_at":"2026-11-05T10:00:00Z"}]'::jsonb)`,
      [b4],
    );

    const b5 = (
      await one<{ id: string }>(
        `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
         values ($1, 'match-making', now() - interval '3 days', now() - interval '3 days' + interval '30 minutes', 'completed', 'Dave', 'dave@example.com', 150000)
         returning id`,
        [dave],
      )
    ).id;
    await t.db.query("insert into public.session_notes (booking_id, body, files) values ($1, '', '[]'::jsonb)", [b5]);

    await t.asUser(dave);
    const summary = await one<{
      upcoming: number;
      completed: number;
      past: number;
      total: number;
      held_sessions: number;
      latest_notes_id: string | null;
    }>("select upcoming, completed, past, total, held_sessions, latest_notes_id from public.my_bookings_summary()");

    expect(summary).toEqual({
      upcoming: 0,
      completed: 2,
      past: 0,
      total: 2,
      held_sessions: 2,
      latest_notes_id: b4,
    });
  });

  it("clamps the page limit and returns nothing past the end", async () => {
    await t.asOwner();
    const carol = (await one<{ id: string }>("select id from public.profiles where email = 'carol@example.com'")).id;
    const cap = await t.createUser("cap@example.com");
    await t.asOwner();
    await t.db.query(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise)
       select $1, 'career-consultation', now() + make_interval(days => 100 + i), now() + make_interval(days => 100 + i, mins => 30), 'confirmed', 'Cap', 'cap@example.com', 100000
         from generate_series(1, 51) i`,
      [cap],
    );

    await t.asUser(carol);
    const minClamped = await rows<{ id: string; total: number }>("select id, total from public.my_bookings_page('all', 0, 0)");
    expect(minClamped).toHaveLength(1);
    expect(Number(minClamped[0]?.total)).toBe(3);

    const negClamped = await rows<{ id: string }>("select id from public.my_bookings_page('all', -5, 0)");
    expect(negClamped).toHaveLength(1);

    const pastEnd = await rows<{ id: string }>("select id from public.my_bookings_page('all', 10, 999)");
    expect(pastEnd).toHaveLength(0);

    await t.asUser(cap);
    const maxClamped = await rows<{ id: string; total: number }>("select id, total from public.my_bookings_page('upcoming', 1000, 0)");
    expect(maxClamped).toHaveLength(50);
    expect(Number(maxClamped[0]?.total)).toBe(51);
  });
});

