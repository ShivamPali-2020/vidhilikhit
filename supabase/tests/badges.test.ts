import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261113090000_badges.sql`: the badge settings (owners change, anyone signed
 * in reads), and tags shown as client badges (their own `my_badge_tags()`).
 */
describe("loyalty badges", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let asha: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    asha = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('helper@example.com', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("seeds the four badges, readable by anyone, changeable only by owners", async () => {
    await t.asUser(asha);
    expect((await t.db.query<{ kind: string }>("select kind from public.badge_settings order by kind")).rows.map((row) => row.kind).sort()).toEqual(["longterm", "loyal", "premium", "regular"]);
    // Row-level security hides the rows from a non-owner's update (nothing changes).
    expect((await t.db.query("update public.badge_settings set threshold = 5 where kind = 'regular' returning kind")).rows).toHaveLength(0);
    await t.asUser(team);
    expect((await t.db.query("update public.badge_settings set threshold = 5 where kind = 'regular' returning kind")).rows).toHaveLength(0);
    await t.asUser(owner);
    await t.db.query("update public.badge_settings set threshold = 5, color = 'violet', name = '{\"en\":\"Friend\"}' where kind = 'regular'");
    await t.asOwner();
    expect((await t.db.query<{ threshold: number; color: string }>("select threshold, color from public.badge_settings where kind = 'regular'")).rows[0]).toMatchObject({ threshold: 5, color: "violet" });
    // Only the fixed colours.
    await t.asUser(owner);
    await expect(t.db.query("update public.badge_settings set color = 'neon' where kind = 'loyal'")).rejects.toThrow();
  });

  it("gives a client their own shown tags as badges", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("insert into public.client_tags (name, shown, color, label) values ('Family', true, 'amber', '{\"en\":\"Family\"}') returning id");
    const hidden = (await t.db.query<{ id: string }>("insert into public.client_tags (name) values ('Difficult') returning id")).rows[0]!;
    await t.db.query("insert into public.client_tag_members (tag_id, email) values ($1, 'asha@example.com'), ($2, 'asha@example.com')", [rows[0]!.id, hidden.id]);

    await t.asUser(asha);
    const badges = await t.db.query<{ name: unknown; color: string }>("select name, color from public.my_badge_tags()");
    expect(badges.rows).toHaveLength(1);
    expect(badges.rows[0]).toMatchObject({ color: "amber" });

    // Another client sees none of Asha's.
    await t.asUser(team);
    expect((await t.db.query("select * from public.my_badge_tags()")).rows).toHaveLength(0);
  });
});
