import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/** `20261101090000_rashifal_overrides.sql`: public to read, admins write, keys checked. */
describe("Rashifal overrides", () => {
  let t: TestDatabase;
  let owner: string;
  let client: string;
  const text = "A gentle day for Mesh: finish what you started and speak kindly at home.";

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    client = await t.createUser("client@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("are written by admins and read by anyone, without who wrote them", async () => {
    await t.asUser(owner);
    await t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('daily', '2026-11-01', 0, 'en', $1)", [text]);
    await t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('weekly', '2026-11-02', 0, 'hi', $1)", [text]);
    await t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('monthly', '2026-11', 11, 'mr', $1)", [text]);
    await t.asAnon();
    expect((await t.db.query("select period, period_key, rashi, lang from public.rashifal_overrides order by period")).rows).toEqual([
      { period: "daily", period_key: "2026-11-01", rashi: 0, lang: "en" },
      { period: "monthly", period_key: "2026-11", rashi: 11, lang: "mr" },
      { period: "weekly", period_key: "2026-11-02", rashi: 0, lang: "hi" },
    ]);
    await expect(t.db.query("select updated_by from public.rashifal_overrides")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('daily', '2026-11-03', 1, 'en', $1)", [text])).rejects.toThrow(
      /permission denied/,
    );
  });

  it("can't be changed by clients", async () => {
    await t.asUser(client);
    await expect(t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('daily', '2026-11-03', 1, 'en', $1)", [text])).rejects.toThrow(
      /row-level security/,
    );
    await t.db.query("update public.rashifal_overrides set text = 'Hacked by a client, this should never stick.'");
    await t.asOwner();
    expect(Number((await t.db.query<{ n: number }>("select count(*)::int as n from public.rashifal_overrides where text like 'Hacked%'")).rows[0]?.n)).toBe(0);
  });

  it("are one per rashi, period and language", async () => {
    await t.asUser(owner);
    await expect(t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('daily', '2026-11-01', 0, 'en', $1)", [text])).rejects.toThrow(/unique/);
  });

  it.each([
    ["a week not starting on Monday", "weekly", "2026-11-03"],
    ["a month written as a day", "monthly", "2026-11-01"],
    ["a day written as a month", "daily", "2026-11"],
  ])("refuse %s", async (_, period, key) => {
    await t.asUser(owner);
    await expect(t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ($1, $2, 2, 'en', $3)", [period, key, text])).rejects.toThrow(
      /check constraint/,
    );
  });

  it("need real words and a real rashi", async () => {
    await t.asUser(owner);
    await expect(t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('daily', '2026-11-05', 3, 'en', 'Too short')")).rejects.toThrow(/check constraint/);
    await expect(t.db.query("insert into public.rashifal_overrides (period, period_key, rashi, lang, text) values ('daily', '2026-11-05', 12, 'en', $1)", [text])).rejects.toThrow(/check constraint/);
  });
});
