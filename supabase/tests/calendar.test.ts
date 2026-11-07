import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261109090000_calendar.sql`: the Calendar page's bookings for a stretch of
 * dates (amounts for owners only), a session's flag when its event changed in
 * Google Calendar, the backend-only calendar settings, and live updates that
 * only the team can hear.
 */
describe("calendar", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;

  type CalendarRow = { id: string; status: string; amount_paise: number | null; consultations: number | null; calendar_flag: unknown };
  const range = (from: string, to: string) =>
    t.db.query<CalendarRow>("select id, status, amount_paise, consultations, calendar_flag from public.dashboard_calendar($1, $2)", [from, to]);

  const book = async (startsAt: string, minutes: number, extra: Record<string, unknown> = {}) => {
    await t.asOwner();
    const columns = ["service_slug", "starts_at", "ends_at", "contact_name", "contact_email", "amount_paise", ...Object.keys(extra)];
    const values = ["career-consultation", startsAt, new Date(Date.parse(startsAt) + minutes * 60_000).toISOString(), "Asha", "asha@example.com", 329900, ...Object.values(extra)];
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.bookings (${columns.join(", ")}) values (${columns.map((_, index) => `$${index + 1}`).join(", ")}) returning id`,
      values.map((value) => (value !== null && typeof value === "object" ? JSON.stringify(value) : value)),
    );
    return rows[0]!.id;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('helper@example.com', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("gives the bookings in a stretch of dates, amounts for owners only, a client's unfinished payment left out", async () => {
    const confirmed = await book("2030-03-04T04:30:00Z", 25, { status: "confirmed" });
    const request = await book("2030-03-04T04:30:00Z", 75, { status: "awaiting_approval", combo: { consultations: 3, form: [] } });
    await book("2030-03-04T06:00:00Z", 25, { status: "held" });
    const later = await book("2030-03-20T04:30:00Z", 25, { status: "confirmed" });

    await t.asUser(owner);
    const week = (await range("2030-03-02T00:00:00Z", "2030-03-09T00:00:00Z")).rows;
    expect(week.map((row) => row.id).sort()).toEqual([confirmed, request].sort());
    expect(week.find((row) => row.id === request)).toMatchObject({ status: "awaiting_approval", consultations: 3, amount_paise: 329900 });

    await t.asUser(team);
    const seen = (await range("2030-03-02T00:00:00Z", "2030-03-31T00:00:00Z")).rows;
    expect(seen.map((row) => row.id).at(-1)).toBe(later);
    expect(seen).toHaveLength(3);
    expect(seen.every((row) => row.amount_paise === null)).toBe(true);
  });

  it("refuses more than 62 days, and anyone outside the team", async () => {
    await t.asUser(owner);
    await expect(range("2030-01-01T00:00:00Z", "2030-04-01T00:00:00Z")).rejects.toThrow(/62 days/);
    await t.asUser(client);
    await expect(range("2030-03-02T00:00:00Z", "2030-03-09T00:00:00Z")).rejects.toThrow(/permission denied|not allowed/);
    await t.asAnon();
    await expect(range("2030-03-02T00:00:00Z", "2030-03-09T00:00:00Z")).rejects.toThrow(/permission denied/);
  });

  it("keeps a session's calendar flag in shape, readable by the team", async () => {
    const id = await book("2030-04-01T04:30:00Z", 25, { status: "confirmed" });
    await t.asOwner();
    const moved = { kind: "moved", startsAt: "2030-04-01T05:30:00Z", endsAt: "2030-04-01T05:55:00Z" };
    await t.db.query("update public.bookings set calendar_flag = $1 where id = $2", [JSON.stringify(moved), id]);
    await expect(t.db.query("update public.bookings set calendar_flag = $1 where id = $2", [JSON.stringify({ kind: "moved" }), id])).rejects.toThrow(/check constraint/);
    await expect(t.db.query("update public.bookings set calendar_flag = $1 where id = $2", [JSON.stringify({ kind: "gone" }), id])).rejects.toThrow(/check constraint/);
    await t.asUser(team);
    expect((await t.db.query<{ calendar_flag: unknown }>("select calendar_flag from public.bookings where id = $1", [id])).rows[0]!.calendar_flag).toEqual(moved);
  });

  it("keeps the calendar settings to the backend", async () => {
    await t.asOwner();
    await t.db.query("insert into public.calendar_settings (also_invite) values ('{siddhesh.personal@gmail.com}')");
    await expect(t.db.query("insert into public.calendar_settings (id) values (false)")).rejects.toThrow(/check constraint/);
    for (const who of [owner, team]) {
      await t.asUser(who);
      await expect(t.db.query("select * from public.calendar_settings")).rejects.toThrow(/permission denied/);
    }
  });

  it("broadcasts each change as an id and status that only the team can hear", async () => {
    await t.asOwner();
    await t.db.query("delete from realtime.messages");
    const id = await book("2030-05-01T04:30:00Z", 25, { status: "awaiting_approval" });
    await t.db.query("update public.bookings set status = 'confirmed' where id = $1", [id]);
    await t.db.query("update public.bookings set details = '{}' where id = $1", [id]); // not something the calendar shows
    await t.db.query("insert into public.time_off (starts_at, ends_at) values ('2030-05-02T00:00:00Z', '2030-05-03T00:00:00Z')");

    const { rows } = await t.db.query<{ topic: string; payload: Record<string, unknown>; private: boolean }>("select topic, payload, private from realtime.messages order by id");
    expect(rows.map((row) => row.payload)).toEqual([
      { table: "bookings", id, status: "awaiting_approval" },
      { table: "bookings", id, status: "confirmed" },
      expect.objectContaining({ table: "time_off", status: null }),
    ]);
    expect(rows.every((row) => row.topic === "dashboard:bookings" && row.private)).toBe(true);

    const heard = async (who: string | null) => {
      if (who) await t.asUser(who);
      else await t.asAnon();
      await t.db.exec("select set_config('realtime.topic', 'dashboard:bookings', false)");
      const count = (await t.db.query<{ count: number }>("select count(*)::int as count from realtime.messages")).rows[0]!.count;
      await t.db.exec("select set_config('realtime.topic', '', false)");
      return count;
    };
    expect(await heard(owner)).toBe(3);
    expect(await heard(team)).toBe(3);
    expect(await heard(client)).toBe(0);
    expect(await heard(null)).toBe(0);

    // Removing time off is news too.
    await t.asOwner();
    await t.db.query("delete from public.time_off");
    const last = (await t.db.query<{ payload: Record<string, unknown> }>("select payload from realtime.messages order by id desc limit 1")).rows[0]!.payload;
    expect(last).toMatchObject({ table: "time_off", status: null });
  });
});
