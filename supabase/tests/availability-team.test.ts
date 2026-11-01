import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261031180000_availability_team.sql`: the weekly hours and session rules,
 * time off, and the team's names and booking emails — who may read and change
 * each, and what the database refuses.
 */
describe("availability and team", () => {
  let t: TestDatabase;
  let owner: string;
  let admin: string;
  let client: string;

  const DAY = [
    ["10:00", "13:00"],
    ["17:00", "20:00"],
  ];
  const WEEK = [[], DAY, DAY, DAY, DAY, DAY, DAY];

  const count = async (sql: string, params: unknown[] = []) =>
    Number((await t.db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]?.n);

  const saveHours = (hours: unknown, extra = "") =>
    t.db.query(
      `insert into public.availability (hours, gap_minutes, step_minutes, min_notice_minutes, max_days_ahead)
       values ($1::jsonb, 10, 30, 360, 30)
       on conflict (id) do update set hours = excluded.hours ${extra}`,
      [JSON.stringify(hours)],
    );

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    admin = await t.createUser("assistant@example.com");
    client = await t.createUser("client@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('assistant@example.com', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("availability", () => {
    it("is set and changed by admins, who are stamped as the editor", async () => {
      await t.asUser(admin);
      await saveHours(WEEK);
      await t.db.query("update public.availability set gap_minutes = 15, max_days_ahead = 60");
      const { rows } = await t.db.query<{ gap_minutes: number; max_days_ahead: number; updated_by: string }>(
        "select gap_minutes, max_days_ahead, updated_by from public.availability",
      );
      expect(rows).toEqual([{ gap_minutes: 15, max_days_ahead: 60, updated_by: admin }]);
    });

    it("has a single row", async () => {
      await t.asUser(owner);
      await expect(
        t.db.query(
          "insert into public.availability (id, hours, gap_minutes, step_minutes, min_notice_minutes, max_days_ahead) values (false, $1::jsonb, 10, 30, 360, 30)",
          [JSON.stringify(WEEK)],
        ),
      ).rejects.toThrow(/check constraint/);
    });

    it("is hidden from clients and visitors, who can't change it", async () => {
      await t.asUser(client);
      expect(await count("select 1 from public.availability")).toBe(0);
      await expect(saveHours(WEEK)).rejects.toThrow(/row-level security/);
      await t.db.query("update public.availability set gap_minutes = 0");
      await t.asAnon();
      await expect(t.db.query("select 1 from public.availability")).rejects.toThrow(/permission denied/);
      await t.asOwner();
      expect((await t.db.query<{ gap_minutes: number }>("select gap_minutes from public.availability")).rows[0]?.gap_minutes).toBe(15);
    });

    it.each([
      ["six days", WEEK.slice(1)],
      ["closing before opening", [[], [["13:00", "10:00"]], [], [], [], [], []]],
      ["overlapping hours", [[], [["10:00", "13:00"], ["12:00", "14:00"]], [], [], [], [], []]],
      ["hours out of order", [[], [["17:00", "20:00"], ["10:00", "13:00"]], [], [], [], [], []]],
      ["a time that isn't one", [[], [["9:00", "13:00"]], [], [], [], [], []]],
      ["24:00", [[], [["20:00", "24:00"]], [], [], [], [], []]],
      ["a number instead of a time", [[], [[10, 13]], [], [], [], [], []]],
      ["not a list", { monday: DAY }],
    ])("refuses %s", async (_, hours) => {
      await t.asUser(owner);
      await expect(saveHours(hours)).rejects.toThrow(/check constraint/);
    });

    it("accepts back-to-back hours and closed days", async () => {
      await t.asUser(owner);
      await saveHours([[], [["06:00", "12:00"], ["12:00", "23:30"]], [], [], [], [], [["10:00", "11:00"]]]);
    });

    it.each([
      ["a gap over two hours", "gap_minutes = 121"],
      ["an odd start-time step", "step_minutes = 25"],
      ["notice over two weeks", "min_notice_minutes = 20161"],
      ["no bookable days", "max_days_ahead = 0"],
      ["over 180 days ahead", "max_days_ahead = 181"],
    ])("refuses %s", async (_, change) => {
      await t.asUser(owner);
      await expect(t.db.query(`update public.availability set ${change}`)).rejects.toThrow(/check constraint/);
    });
  });

  describe("time off", () => {
    it("is added, changed and removed by admins", async () => {
      await t.asUser(admin);
      const { rows } = await t.db.query<{ id: string; updated_by: string }>(
        `insert into public.time_off (starts_at, ends_at, all_day, note)
         values ('2026-11-11T18:30:00Z', '2026-11-14T18:30:00Z', true, 'Diwali') returning id, updated_by`,
      );
      const id = rows[0]?.id;
      expect(rows[0]?.updated_by).toBe(admin);
      await t.db.query("update public.time_off set note = 'Diwali with family' where id = $1", [id]);
      await t.asUser(owner);
      expect((await t.db.query<{ note: string }>("select note from public.time_off where id = $1", [id])).rows[0]?.note).toBe("Diwali with family");
      await t.db.query("delete from public.time_off where id = $1", [id]);
      expect(await count("select 1 from public.time_off")).toBe(0);
    });

    it("is private to the team", async () => {
      await t.asOwner();
      await t.db.query("insert into public.time_off (starts_at, ends_at) values ('2026-11-20T11:30:00Z', '2026-11-20T14:30:00Z')");
      await t.asUser(client);
      expect(await count("select 1 from public.time_off")).toBe(0);
      await expect(
        t.db.query("insert into public.time_off (starts_at, ends_at) values ('2026-11-21T11:30:00Z', '2026-11-21T14:30:00Z')"),
      ).rejects.toThrow(/row-level security/);
      await t.db.query("delete from public.time_off");
      await t.asAnon();
      await expect(t.db.query("select 1 from public.time_off")).rejects.toThrow(/permission denied/);
      await t.asOwner();
      expect(await count("select 1 from public.time_off")).toBe(1);
    });

    it.each([
      ["ending before it starts", "'2026-11-20T14:30:00Z', '2026-11-20T11:30:00Z'"],
      ["longer than a year", "'2026-11-20T00:00:00Z', '2027-11-22T00:00:00Z'"],
    ])("refuses time off %s", async (_, times) => {
      await t.asUser(owner);
      await expect(t.db.query(`insert into public.time_off (starts_at, ends_at) values (${times})`)).rejects.toThrow(/check constraint/);
    });

    it("keeps notes short", async () => {
      await t.asUser(owner);
      await expect(
        t.db.query("insert into public.time_off (starts_at, ends_at, note) values (now(), now() + interval '1 hour', $1)", ["x".repeat(201)]),
      ).rejects.toThrow(/check constraint/);
    });
  });

  describe("the team", () => {
    it("is listed for owners with names, booking emails and last sign-in; the team and clients get nothing", async () => {
      await t.asOwner();
      await t.db.query("update auth.users set last_sign_in_at = '2026-10-30T10:00:00Z' where id = $1", [owner]);
      await t.db.query("insert into public.admin_emails (email) values ('new-helper@example.com')");
      // Owners only since 20261101140000_team_role.sql.
      await t.asUser(admin);
      expect(await count("select 1 from public.team()")).toBe(0);
      await t.asUser(owner);
      const { rows } = await t.db.query("select email, name, is_owner, notify, last_sign_in_at from public.team()");
      expect(rows).toEqual([
        { email: "siddhesh@example.com", name: "", is_owner: true, notify: true, last_sign_in_at: new Date("2026-10-30T10:00:00Z") },
        { email: "assistant@example.com", name: "", is_owner: false, notify: false, last_sign_in_at: null },
        { email: "new-helper@example.com", name: "", is_owner: false, notify: false, last_sign_in_at: null },
      ]);
      await t.asUser(client);
      expect(await count("select 1 from public.team()")).toBe(0);
    });

    it("can be renamed and given booking emails by the owner", async () => {
      await t.asUser(owner);
      await t.db.query("update public.admin_emails set name = 'Priya', notify = true where email = 'assistant@example.com'");
      await t.db.query("update public.admin_emails set notify = false where email = 'siddhesh@example.com'");
      const { rows } = await t.db.query("select email, name, notify from public.team() order by email");
      expect(rows).toEqual([
        { email: "assistant@example.com", name: "Priya", notify: true },
        { email: "new-helper@example.com", name: "", notify: false },
        { email: "siddhesh@example.com", name: "", notify: false },
      ]);
    });

    it("lets only owners change the team (not even a team member's own row), and nobody make an owner from the website", async () => {
      await t.asUser(admin);
      await t.db.query("update public.admin_emails set notify = false, name = 'Priya K' where email = 'assistant@example.com'");
      await t.db.query("update public.admin_emails set name = 'Not me' where email = 'siddhesh@example.com'");
      await expect(t.db.query("update public.admin_emails set is_owner = true where email = 'assistant@example.com'")).rejects.toThrow(
        /permission denied/,
      );
      await t.asUser(owner);
      await expect(t.db.query("update public.admin_emails set email = 'x@example.com' where email = 'assistant@example.com'")).rejects.toThrow(
        /permission denied/,
      );
      await t.asOwner();
      const { rows } = await t.db.query("select email, name, notify, is_owner from public.admin_emails where email <> 'new-helper@example.com' order by email");
      expect(rows).toEqual([
        { email: "assistant@example.com", name: "Priya", notify: true, is_owner: false },
        { email: "siddhesh@example.com", name: "", notify: false, is_owner: true },
      ]);
    });

    it("refuses names that are too long or padded", async () => {
      await t.asUser(owner);
      await expect(t.db.query("update public.admin_emails set name = $1 where email = 'assistant@example.com'", ["x".repeat(61)])).rejects.toThrow(
        /check constraint/,
      );
      await expect(t.db.query("update public.admin_emails set name = ' Priya' where email = 'assistant@example.com'")).rejects.toThrow(
        /check constraint/,
      );
    });

    it("keeps clients from renaming anyone", async () => {
      await t.asUser(client);
      await t.db.query("update public.admin_emails set name = 'Hacked'");
      await t.asOwner();
      expect(await count("select 1 from public.admin_emails where name = 'Hacked'")).toBe(0);
    });
  });
});
