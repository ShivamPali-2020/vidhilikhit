import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261105110000_client_tags.sql`: owners set Loyal and make and use tags;
 * the team only sees them; clients see nothing. Campaigns can go to Loyal
 * clients or a tag.
 */
describe("client types", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;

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

  it("lets owners set Loyal, take it away and give it back to the count", async () => {
    await t.asUser(owner);
    await t.db.query("select public.set_loyalty('Asha@Example.com', true)");
    await t.db.query("select public.set_loyalty('ravi@example.com', false)");
    expect((await t.db.query("select email, loyal, set_by from public.client_loyalty order by email")).rows).toEqual([
      { email: "asha@example.com", loyal: true, set_by: owner },
      { email: "ravi@example.com", loyal: false, set_by: owner },
    ]);
    await t.db.query("select public.set_loyalty('ravi@example.com', null)");
    expect((await t.db.query("select email from public.client_loyalty")).rows).toEqual([{ email: "asha@example.com" }]);
    await expect(t.db.query("insert into public.client_loyalty (email, loyal) values ('x@example.com', true)")).rejects.toThrow(/permission denied/);

    await t.asUser(team);
    expect((await t.db.query("select email from public.client_loyalty")).rows).toEqual([{ email: "asha@example.com" }]);
    await expect(t.db.query("select public.set_loyalty('asha@example.com', false)")).rejects.toThrow(/Only an owner/);

    await t.asUser(client);
    expect((await t.db.query("select email from public.client_loyalty")).rows).toEqual([]);
  });

  it("lets owners make tags and tag clients; the team only sees them", async () => {
    await t.asUser(owner);
    const { rows } = await t.db.query<{ id: string }>("insert into public.client_tags (name) values ('VIP') returning id");
    const vip = rows[0]!.id;
    await expect(t.db.query("insert into public.client_tags (name) values ('vip')")).rejects.toThrow(/duplicate key/);
    await expect(t.db.query("insert into public.client_tags (name) values (' padded ')")).rejects.toThrow(/check constraint/);
    await t.db.query("insert into public.client_tag_members (tag_id, email) values ($1, 'asha@example.com')", [vip]);
    await expect(t.db.query("insert into public.client_tag_members (tag_id, email) values ($1, 'Ravi@example.com')", [vip])).rejects.toThrow(/check constraint/);

    await t.asUser(team);
    expect((await t.db.query("select email from public.client_tag_members")).rows).toEqual([{ email: "asha@example.com" }]);
    await expect(t.db.query("insert into public.client_tags (name) values ('Mine')")).rejects.toThrow(/row-level security/);
    expect((await t.db.query("delete from public.client_tag_members returning email")).rows).toEqual([]);

    await t.asUser(client);
    expect((await t.db.query("select id from public.client_tags")).rows).toEqual([]);

    await t.asUser(owner);
    const campaign = await t.db.query<{ id: string }>("insert into public.email_campaigns (subject, audience, tag_id) values ('For VIPs', 'tag', $1) returning id", [vip]);
    await t.db.query("insert into public.email_campaigns (subject, audience) values ('For Loyal', 'loyal')");
    await expect(t.db.query("insert into public.email_campaigns (subject, audience) values ('x', 'everyone')")).rejects.toThrow(/check constraint/);

    // Removing a tag removes its members, and a campaign to it goes to nobody.
    await t.db.query("delete from public.client_tags where id = $1", [vip]);
    expect((await t.db.query("select email from public.client_tag_members")).rows).toEqual([]);
    expect((await t.db.query("select tag_id from public.email_campaigns where id = $1", [campaign.rows[0]!.id])).rows).toEqual([{ tag_id: null }]);
  });
});
