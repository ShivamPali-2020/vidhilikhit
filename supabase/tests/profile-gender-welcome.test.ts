import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/** `20261027090000_profile_gender_welcome.sql`: gender on the profile, and the once-only welcome email. */
describe("profile gender and the welcome email", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  const claim = () => t.db.query<{ email: string; full_name: string; locale: string; gender: string | null }>(
    "select * from public.claim_welcome()",
  );

  describe("gender", () => {
    it("can be set by the person to male or female, and nothing else", async () => {
      const id = await t.createUser("gender@example.com");
      await t.asUser(id);
      await t.db.query("update public.profiles set gender = 'female' where id = $1", [id]);
      await expect(t.db.query("update public.profiles set gender = 'other' where id = $1", [id])).rejects.toThrow(/check constraint/);
      await t.db.query("update public.profiles set gender = null where id = $1", [id]);
      await t.db.query("update public.profiles set gender = 'male' where id = $1", [id]);
      expect((await t.db.query("select gender from public.profiles where id = $1", [id])).rows[0]).toEqual({ gender: "male" });
    });

    it("can't be changed on someone else's profile", async () => {
      const kiran = await t.createUser("kiran@example.com");
      const neha = await t.createUser("neha@example.com");
      await t.asUser(kiran);
      await t.db.query("update public.profiles set gender = 'male' where id = $1", [neha]);
      await t.asOwner();
      expect((await t.db.query("select gender from public.profiles where id = $1", [neha])).rows[0]).toEqual({ gender: null });
    });
  });

  describe("welcome email", () => {
    it("is claimed once, with what the email needs", async () => {
      const id = await t.createUser("welcome@example.com", { meta: { full_name: "Sita Rao", locale: "hi" } });
      await t.asUser(id);
      expect((await claim()).rows).toEqual([{ email: "welcome@example.com", full_name: "Sita Rao", locale: "hi", gender: null }]);
      expect((await claim()).rows).toEqual([]);
    });

    it("waits until the email is proven", async () => {
      const id = await t.createUser("unproven@example.com", { confirmed: false });
      await t.asUser(id);
      expect((await claim()).rows).toEqual([]);
      await t.asOwner();
      await t.db.query("update auth.users set email_confirmed_at = now() where id = $1", [id]);
      await t.asUser(id);
      expect((await claim()).rows).toHaveLength(1);
    });

    it("can be given back after a failed send, so it is tried again", async () => {
      const id = await t.createUser("retry@example.com");
      await t.asUser(id);
      expect((await claim()).rows).toHaveLength(1);
      await t.db.query("select public.release_welcome()");
      expect((await claim()).rows).toHaveLength(1);
    });

    it("can't be marked or cleared directly, and not by visitors who aren't signed in", async () => {
      const id = await t.createUser("direct@example.com");
      await t.asUser(id);
      await expect(t.db.query("update public.profiles set welcomed_at = now() where id = $1", [id])).rejects.toThrow(/permission denied/);
      await t.asAnon();
      await expect(claim()).rejects.toThrow(/permission denied/);
    });
  });
});
