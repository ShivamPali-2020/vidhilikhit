import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261105130000_campaign_media.sql`: campaign pictures (public, owners add
 * and remove) and attached files (private, owners only, kept while it goes
 * out), the attachments list owners save on a draft, and a campaign that
 * emailed anyone staying.
 */
describe("campaign pictures and files", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  const count = async (sql: string, params: unknown[] = []) => (await t.db.query(sql, params)).rows.length;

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

  it("has a public bucket for pictures (1 MB, JPEG or PNG) and a private one for files (10 MB)", async () => {
    await t.asOwner();
    expect((await t.db.query("select id, public, file_size_limit::int as size from storage.buckets where id like 'campaign-%' order by id")).rows).toEqual([
      { id: "campaign-files", public: false, size: 10485760 },
      { id: "campaign-images", public: true, size: 1048576 },
    ]);
  });

  it("lets owners, and only owners, add and remove pictures and files", async () => {
    for (const user of [team, client]) {
      await t.asUser(user);
      for (const bucket of ["campaign-images", "campaign-files"]) {
        await expect(t.db.query("insert into storage.objects (bucket_id, name) values ($1, 'c1/x.jpg')", [bucket])).rejects.toThrow(/row-level security/);
      }
    }
    await t.asAnon();
    await expect(t.db.query("insert into storage.objects (bucket_id, name) values ('campaign-images', 'c1/x.jpg')")).rejects.toThrow(/row-level security/);

    await t.asUser(owner);
    await t.db.query("insert into storage.objects (bucket_id, name) values ('campaign-images', 'c1/diya.jpg'), ('campaign-files', 'c1/offer.pdf')");
    expect(await count("select 1 from storage.objects where bucket_id like 'campaign-%'")).toBe(2);
    await t.asUser(team);
    expect(await count("select 1 from storage.objects where bucket_id like 'campaign-%'")).toBe(0);
    await t.asUser(owner);
    await t.db.query("delete from storage.objects where bucket_id like 'campaign-%'");
    expect(await count("select 1 from storage.objects where bucket_id like 'campaign-%'")).toBe(0);
  });

  it("keeps a draft's attachments as a short list owners save (names, not files)", async () => {
    await t.asUser(owner);
    const { rows } = await t.db.query<{ id: string }>("insert into public.email_campaigns (subject) values ('Offer') returning id");
    const id = rows[0]!.id;
    await t.db.query("update public.email_campaigns set attachments = $2 where id = $1", [id, JSON.stringify([{ name: "Offer.pdf", path: "Offer.pdf", size: 10, type: "application/pdf" }])]);
    expect((await t.db.query("select attachments from public.email_campaigns where id = $1", [id])).rows).toEqual([{ attachments: [{ name: "Offer.pdf", path: "Offer.pdf", size: 10, type: "application/pdf" }] }]);
    const six = Array.from({ length: 6 }, (_, at) => ({ name: `${at}.pdf`, path: `${at}.pdf`, size: 1, type: "application/pdf" }));
    await expect(t.db.query("update public.email_campaigns set attachments = $2 where id = $1", [id, JSON.stringify(six)])).rejects.toThrow(/check/);
    await expect(t.db.query("update public.email_campaigns set attachments = '{}'::jsonb where id = $1", [id])).rejects.toThrow(/check/);
  });

  it("keeps a stopped campaign that emailed anyone (its pictures are in those emails); one that emailed nobody can go", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      "insert into public.email_campaigns (subject, status, sent) values ('Reached some', 'cancelled', 3), ('Reached none', 'cancelled', 0) returning id",
    );
    await t.asUser(owner);
    await t.db.query("delete from public.email_campaigns where id = any($1)", [rows.map((row) => row.id)]);
    await t.asOwner();
    expect((await t.db.query("select subject from public.email_campaigns where id = any($1)", [rows.map((row) => row.id)])).rows).toEqual([{ subject: "Reached some" }]);
  });
});
