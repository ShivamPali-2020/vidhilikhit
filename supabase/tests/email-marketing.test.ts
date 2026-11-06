import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261105090000_simplify_dashboard.sql`: the Rashifal table and the page
 * words are gone, the rest of the content store stays.
 * `20261105100000_email_marketing.sql`: subscribers (only those who said
 * yes), campaigns owners write, and their recipients, all private to owners.
 * `20261106090000_hand_picked_audiences.sql`: a client emailed only because an
 * owner chose them stays "never asked" (null) until they say yes or no.
 */
describe("a lighter dashboard", () => {
  let t: TestDatabase;
  let owner: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("has no Rashifal readings table any more", async () => {
    await t.asOwner();
    expect((await t.db.query("select to_regclass('public.rashifal_overrides') as table")).rows).toEqual([{ table: null }]);
  });

  it("keeps only the documents the dashboard still saves", async () => {
    await t.asUser(owner);
    await t.db.query(`insert into public.site_content (key, draft) values ('site', '{}'), ('services:hi', '{}'), ('pages', '{}'), ('layout:home', '{}')`);
    for (const key of ["page:home:en", "rashifal:en", "other"]) {
      await expect(t.db.query("insert into public.site_content (key, draft) values ($1, '{}')", [key])).rejects.toThrow(/site_content_known_keys/);
    }
  });
});

describe("email marketing", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  let unproven: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    unproven = await t.createUser("ravi@example.com", { confirmed: false });
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('helper@example.com', false)");
    await t.createBooking("meera@example.com");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("subscribes a client only when they say yes, from their own account", async () => {
    await t.asUser(client);
    expect((await t.db.query("select public.my_marketing() as on")).rows).toEqual([{ on: null }]);
    await t.db.query("select public.set_my_marketing(true)");
    expect((await t.db.query("select public.my_marketing() as on")).rows).toEqual([{ on: true }]);
    await t.db.query("select public.set_my_marketing(false)");
    expect((await t.db.query("select public.my_marketing() as on")).rows).toEqual([{ on: false }]);
    await expect(t.db.query("select email from public.email_subscribers")).resolves.toMatchObject({ rows: [] });

    await t.asUser(unproven);
    await expect(t.db.query("select public.set_my_marketing(true)")).rejects.toThrow(/proven email/);
  });

  it("lets owners, and only owners, subscribe or unsubscribe a client, never seeing the link's secret", async () => {
    await t.asUser(owner);
    await t.db.query("select public.set_subscription('Meera@Example.com', true)");
    expect((await t.db.query("select email, name, subscribed, changed_by from public.email_subscribers where email = 'meera@example.com'")).rows).toEqual([
      { email: "meera@example.com", name: "Guest", subscribed: true, changed_by: "team" },
    ]);
    await expect(t.db.query("select token from public.email_subscribers")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("update public.email_subscribers set subscribed = false")).rejects.toThrow(/permission denied/);

    await t.asUser(team);
    await expect(t.db.query("select public.set_subscription('meera@example.com', false)")).rejects.toThrow(/Only an owner/);
    expect((await t.db.query("select email from public.email_subscribers")).rows).toEqual([]);

    await t.asAnon();
    await expect(t.db.query("select public.my_marketing()")).rejects.toThrow(/permission denied/);
  });

  it("keeps a hand-picked client who was never asked as not asked, until they say yes or no", async () => {
    const kiran = await t.createUser("kiran@example.com");
    await t.asOwner();
    // What the backend adds before a hand-picked campaign emails them.
    await t.db.query("insert into public.email_subscribers (email, name, locale, subscribed, changed_by) values ('kiran@example.com', 'Kiran', 'mr', null, 'team')");
    await t.asUser(kiran);
    expect((await t.db.query("select public.my_marketing() as on")).rows).toEqual([{ on: null }]);
    await t.db.query("select public.set_my_marketing(true)");
    expect((await t.db.query("select public.my_marketing() as on")).rows).toEqual([{ on: true }]);
  });

  it("lets owners write and remove drafts, but not send or count them", async () => {
    await t.asUser(owner);
    const { rows } = await t.db.query<{ id: string; created_by: string }>(
      "insert into public.email_campaigns (kind, subject, body) values ('greeting', 'Happy Diwali', 'Wishing you light') returning id, created_by",
    );
    const id = rows[0]!.id;
    expect(rows[0]!.created_by).toBe(owner);
    await t.db.query("update public.email_campaigns set subject = 'Happy Diwali, {name}' where id = $1", [id]);
    await expect(t.db.query("update public.email_campaigns set status = 'sent' where id = $1", [id])).rejects.toThrow(/permission denied/);
    await expect(t.db.query("update public.email_campaigns set sent = 100 where id = $1", [id])).rejects.toThrow(/permission denied/);

    await t.asOwner();
    await t.db.query("update public.email_campaigns set status = 'sent' where id = $1", [id]);
    await t.db.query("insert into public.email_campaign_sends (campaign_id, email, status, name, locale) values ($1, 'meera@example.com', 'sent', 'Meera', 'mr')", [id]);

    await t.asUser(owner);
    expect((await t.db.query("update public.email_campaigns set subject = 'Changed' where id = $1 returning id", [id])).rows).toEqual([]);
    expect((await t.db.query("delete from public.email_campaigns where id = $1 returning id", [id])).rows).toEqual([]);
    // Who it went to stays (20261107110000_campaign_recipients.sql), with what made their copy theirs.
    expect((await t.db.query("select email, status, name, locale, picked from public.email_campaign_sends")).rows).toEqual([
      { email: "meera@example.com", status: "sent", name: "Meera", locale: "mr", picked: false },
    ]);

    await t.asUser(team);
    expect((await t.db.query("select id from public.email_campaigns")).rows).toEqual([]);
    expect((await t.db.query("select email from public.email_campaign_sends")).rows).toEqual([]);
    await expect(t.db.query("insert into public.email_campaigns (subject) values ('Mine')")).rejects.toThrow(/row-level security/);
  });
});
