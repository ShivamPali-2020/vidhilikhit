import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261105140000_review_social.sql`: a reviewer's social account, optional,
 * cleaned when it comes in, and public only when they agreed.
 */
describe("a reviewer's social account", () => {
  let t: TestDatabase;
  let owner: string;
  let text = 0;

  /** A review from the website (each with its own words, so none is a repeat). */
  const submit = (network: string | null, handle: string | null, shown: boolean) => {
    text += 1;
    return t.db.query("select public.submit_review($1, $2, 'en', null, null, null, null, true, $3, $4, $5)", [
      "Asha P.",
      `Siddhesh explained my chart with patience, review number ${text}.`,
      network,
      handle,
      shown,
    ]);
  };
  const latest = async () =>
    (await t.db.query<{ social_network: string | null; social_handle: string | null; social_public: boolean }>("select social_network, social_handle, social_public from public.reviews order by created_at desc, id desc limit 1")).rows[0];

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("comes with a review, cleaned: an @, a pasted profile link, spaces", async () => {
    await t.asAnon();
    await submit("instagram", "  @asha.patil ", true);
    await t.asOwner();
    expect(await latest()).toEqual({ social_network: "instagram", social_handle: "asha.patil", social_public: true });

    await t.asAnon();
    await submit("linkedin", "https://www.linkedin.com/in/asha-patil-123/?ref=x", false);
    await t.asOwner();
    expect(await latest()).toEqual({ social_network: "linkedin", social_handle: "asha-patil-123", social_public: false });

    await t.asAnon();
    await submit("youtube", "https://youtube.com/@AshaSings", true);
    await t.asOwner();
    expect(await latest()).toMatchObject({ social_handle: "AshaSings" });
  });

  it("is left out when it isn't a handle, or the network isn't one we know; never public without one", async () => {
    await t.asAnon();
    await submit("instagram", "<script>alert(1)</script>", true);
    await t.asOwner();
    expect(await latest()).toEqual({ social_network: null, social_handle: null, social_public: false });
    await t.asAnon();
    await submit("myspace", "asha", true);
    await t.asOwner();
    expect(await latest()).toEqual({ social_network: null, social_handle: null, social_public: false });
    await expect(t.db.query("update public.reviews set social_public = true where social_handle is null")).rejects.toThrow(/reviews_social_together/);
  });

  it("shows on the website only when the reviewer agreed", async () => {
    await t.asUser(owner);
    await t.db.query("update public.reviews set status = 'approved'");
    await t.asAnon();
    const rows = (await t.db.query<{ social_network: string | null; social_handle: string | null }>("select social_network, social_handle from public.approved_reviews()")).rows;
    expect(rows.filter((row) => row.social_handle).map((row) => row.social_handle).sort()).toEqual(["AshaSings", "asha.patil"]);
    expect(rows.some((row) => row.social_handle === "asha-patil-123")).toBe(false);
  });

  it("can be changed or removed by the team in the dashboard", async () => {
    await t.asUser(owner);
    await t.db.query("update public.reviews set social_network = null, social_handle = null, social_public = false where social_handle = 'asha.patil'");
    await t.db.query("update public.reviews set social_public = true where social_handle = 'asha-patil-123'");
    expect((await t.db.query("select social_handle from public.reviews where social_public order by social_handle")).rows).toEqual([{ social_handle: "AshaSings" }, { social_handle: "asha-patil-123" }]);
  });
});
