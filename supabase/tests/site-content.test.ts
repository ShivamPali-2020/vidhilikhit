import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261031190000_site_content.sql`: drafts only admins see and save, publishing
 * only the backend does, and what's published readable by anyone (the build).
 */
describe("site content", () => {
  let t: TestDatabase;
  let owner: string;
  let admin: string;
  let client: string;

  const count = async (sql: string, params: unknown[] = []) =>
    Number((await t.db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]?.n);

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

  it("lets admins save drafts, stamped with the editor, and shows what isn't live yet", async () => {
    // Prices (`services`) and business details (`site`) are the owner's (20261101140000_team_role.sql).
    await t.asUser(owner);
    await t.db.query(`insert into public.site_content (key, draft) values ('site', '{"contact":{"whatsapp":"919800000000"}}')`);
    await t.db.query(`insert into public.site_content (key, draft) values ('services', '{"items":{"prasna-analysis":{"priceInr":1799}}}')`);
    const { rows } = await t.db.query("select key, has_changes, updated_by from public.site_content order by key");
    expect(rows).toEqual([
      { key: "services", has_changes: true, updated_by: owner },
      { key: "site", has_changes: true, updated_by: owner },
    ]);
    await t.db.query(`update public.site_content set draft = '{"contact":{"whatsapp":"919811111111"}}' where key = 'site'`);
    expect((await t.db.query("select updated_by from public.site_content where key = 'site'")).rows[0]).toEqual({ updated_by: owner });
    await t.asUser(admin);
    await t.db.query(`insert into public.site_content (key, draft) values ('page:home:en', '{}')`);
    expect((await t.db.query("select updated_by, has_changes from public.site_content where key = 'page:home:en'")).rows[0]).toEqual({ updated_by: admin, has_changes: false });
  });

  it("refuses an upsert, which also writes the key (so the dashboard updates the draft, or inserts a new document)", async () => {
    await t.asUser(owner);
    const upsert = `insert into public.site_content (key, draft) values ($1, '{"hidden":["reviews"]}') on conflict (key) do update set key = excluded.key, draft = excluded.draft`;
    await expect(t.db.query(upsert, ["site"])).rejects.toThrow(/permission denied/);
    await expect(t.db.query(upsert, ["pages"])).rejects.toThrow(/permission denied/);
    expect(await count(`select 1 from public.site_content where key = 'site' and draft = '{"contact":{"whatsapp":"919811111111"}}'`)).toBe(1);
  });

  it("keeps drafts from clients and visitors, and nothing is public before it's published", async () => {
    await t.asUser(client);
    expect(await count("select 1 from public.site_content")).toBe(0);
    await expect(t.db.query(`insert into public.site_content (key, draft) values ('page:home:en', '{}')`)).rejects.toThrow(/row-level security/);
    await t.db.query(`update public.site_content set draft = '{"hacked":true}'`);
    await t.asAnon();
    await expect(t.db.query("select 1 from public.site_content")).rejects.toThrow(/permission denied/);
    expect(await count("select * from public.published_content()")).toBe(0);
    await t.asOwner();
    expect(await count(`select 1 from public.site_content where draft ? 'hacked'`)).toBe(0);
  });

  it("doesn't let admins write what's published or call publish themselves", async () => {
    await t.asUser(owner);
    await expect(t.db.query(`update public.site_content set published = draft where key = 'site'`)).rejects.toThrow(/permission denied/);
    await expect(t.db.query(`insert into public.site_content (key, draft, published) values ('services:en', '{}', '{"x":1}')`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.db.query("select * from public.publish_content($1)", [owner])).rejects.toThrow(/permission denied/);
  });

  it("publishes every changed draft at once, logs it, and serves it to anyone", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ keys: string[] }>("select keys from public.publish_content($1)", [owner]);
    expect(rows[0]?.keys).toEqual(["services", "site"]);
    expect(await count("select 1 from public.site_content where has_changes")).toBe(0);

    await t.asAnon();
    const published = await t.db.query<{ key: string; content: unknown }>("select key, content from public.published_content()");
    expect(published.rows).toEqual([
      { key: "services", content: { items: { "prasna-analysis": { priceInr: 1799 } } } },
      { key: "site", content: { contact: { whatsapp: "919811111111" } } },
    ]);

    await t.asUser(admin);
    expect((await t.db.query("select published_by, keys from public.content_publishes")).rows).toEqual([{ published_by: owner, keys: ["services", "site"] }]);
    await t.asUser(client);
    expect(await count("select 1 from public.content_publishes")).toBe(0);
  });

  it("publishes only what changed since, and logs a rebuild with nothing new", async () => {
    await t.asUser(owner);
    await t.db.query(`update public.site_content set draft = '{"items":{"prasna-analysis":{"priceInr":1899}}}' where key = 'services'`);
    await t.asOwner();
    expect((await t.db.query<{ keys: string[] }>("select keys from public.publish_content(null)")).rows[0]?.keys).toEqual(["services"]);
    expect((await t.db.query<{ keys: string[] }>("select keys from public.publish_content(null)")).rows[0]?.keys).toEqual([]);
    expect(await count("select 1 from public.content_publishes")).toBe(3);
  });

  it.each([
    ["a key with capitals", "insert into public.site_content (key) values ('Page:Home')"],
    ["a key with spaces", "insert into public.site_content (key) values ('page home')"],
    ["a list instead of an object", `insert into public.site_content (key, draft) values ('page:about:en', '[]')`],
  ])("refuses %s", async (_, sql) => {
    await t.asUser(owner);
    await expect(t.db.query(sql)).rejects.toThrow(/check constraint/);
  });

  it("accepts page keys with a language", async () => {
    await t.asUser(owner);
    await t.db.query(`insert into public.site_content (key, draft) values ('page:kundli-matching:mr', '{"meta":{"title":"x"}}')`);
  });
});
