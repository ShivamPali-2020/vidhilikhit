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

    // Unassigning the shown tag removes the badge from Asha's account immediately.
    await t.asOwner();
    await t.db.query("delete from public.client_tag_members where tag_id = $1 and email = 'asha@example.com'", [rows[0]!.id]);
    await t.asUser(asha);
    expect((await t.db.query("select * from public.my_badge_tags()")).rows).toHaveLength(0);
  });

  it("lets owners assign and unassign built-in badges per client and syncs Loyal", async () => {
    // Non-owners cannot call set_client_badge or write directly to client_badge_overrides.
    await t.asUser(team);
    await expect(t.db.query("select public.set_client_badge('asha@example.com', 'regular', true)")).rejects.toThrow(/Only an owner/);
    await expect(t.db.query("insert into public.client_badge_overrides (email, kind, granted) values ('asha@example.com', 'regular', true)")).rejects.toThrow(/permission denied/);

    // Owner grants Regular & Loyal, revokes Premium.
    await t.asUser(owner);
    await t.db.query("select public.set_client_badge('Asha@Example.com', 'regular', true)");
    await t.db.query("select public.set_client_badge('asha@example.com', 'loyal', true)");
    await t.db.query("select public.set_client_badge('asha@example.com', 'premium', false)");

    // client_loyalty stays synced with Loyal.
    await t.asOwner();
    expect((await t.db.query<{ loyal: boolean }>("select loyal from public.client_loyalty where email = 'asha@example.com'")).rows[0]).toMatchObject({ loyal: true });

    // Asha reads her own overrides via my_badge_overrides(); team reads none of hers.
    await t.asUser(asha);
    const mine = (await t.db.query<{ kind: string; granted: boolean }>("select kind, granted from public.my_badge_overrides() order by kind")).rows;
    expect(mine).toEqual([
      { kind: "loyal", granted: true },
      { kind: "premium", granted: false },
      { kind: "regular", granted: true },
    ]);
    await t.asUser(team);
    expect((await t.db.query("select * from public.my_badge_overrides()")).rows).toHaveLength(0);

    // Owner unassigns / clears overrides (and set_loyalty clears Loyal override too).
    await t.asUser(owner);
    await t.db.query("select public.set_client_badge('asha@example.com', 'regular', null)");
    await t.db.query("select public.set_loyalty('asha@example.com', null)");
    await t.asUser(asha);
    expect((await t.db.query<{ kind: string }>("select kind from public.my_badge_overrides()")).rows.map((r) => r.kind)).toEqual(["premium"]);
  });
});
