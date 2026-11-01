import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261101120000_owner_bookings.sql`: who made a booking and how it's paid,
 * and owners making owners (never none).
 */
describe("owner bookings and owners", () => {
  let t: TestDatabase;
  let siddhesh: string;
  let shivam: string;
  let helper: string;
  let client: string;

  const owners = async () =>
    (await t.db.query<{ email: string }>("select email from public.admin_emails where is_owner order by email")).rows.map((row) => row.email);

  beforeAll(async () => {
    t = await createTestDatabase();
    shivam = await t.createUser("shivam@example.com");
    siddhesh = await t.createUser("siddhesh@example.com");
    helper = await t.createUser("helper@example.com");
    client = await t.createUser("client@example.com");
    await t.asOwner();
    await t.db.query(
      "insert into public.admin_emails (email, is_owner) values ('shivam@example.com', true), ('siddhesh@example.com', false), ('helper@example.com', false)",
    );
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("bookings", () => {
    it("are online and made by the client unless the backend says otherwise", async () => {
      const id = await t.createBooking("client@example.com", client);
      await t.asOwner();
      expect((await t.db.query("select made_by, paid_by from public.bookings where id = $1", [id])).rows[0]).toEqual({ made_by: null, paid_by: "online" });
    });

    it("record the admin who made one and how it's paid; anything else is refused", async () => {
      const id = await t.createBooking("walk-in@example.com");
      await t.asOwner();
      await t.db.query("update public.bookings set made_by = $2, paid_by = 'outside', amount_paise = 150000 where id = $1", [id, siddhesh]);
      expect((await t.db.query("select made_by, paid_by from public.bookings where id = $1", [id])).rows[0]).toEqual({ made_by: siddhesh, paid_by: "outside" });
      await t.db.query("update public.bookings set paid_by = 'free', amount_paise = 0 where id = $1", [id]);
      await expect(t.db.query("update public.bookings set paid_by = 'cheque' where id = $1", [id])).rejects.toThrow(/check constraint/);
    });

    it("can't be changed from the website, even by admins", async () => {
      const id = await t.createBooking("client@example.com", client);
      await t.asUser(siddhesh);
      await expect(t.db.query("update public.bookings set paid_by = 'free' where id = $1", [id])).rejects.toThrow(/permission denied/);
    });
  });

  describe("owners", () => {
    it("an owner makes another member an owner", async () => {
      await t.asUser(shivam);
      await t.db.query("select public.set_owner('Siddhesh@Example.com ', true)");
      await t.asOwner();
      expect(await owners()).toEqual(["shivam@example.com", "siddhesh@example.com"]);
    });

    it("an admin can't, and nobody can change it by hand", async () => {
      await t.asUser(helper);
      await expect(t.db.query("select public.set_owner('helper@example.com', true)")).rejects.toThrow(/Only an owner/);
      await expect(t.db.query("select public.set_owner('siddhesh@example.com', false)")).rejects.toThrow(/Only an owner/);
      await t.asUser(siddhesh);
      await expect(t.db.query("update public.admin_emails set is_owner = true where email = 'helper@example.com'")).rejects.toThrow(/permission denied/);
      await t.asAnon();
      await expect(t.db.query("select public.set_owner('helper@example.com', true)")).rejects.toThrow(/permission denied/);
      await t.asOwner();
      expect(await owners()).toEqual(["shivam@example.com", "siddhesh@example.com"]);
    });

    it("an owner can step back while another owner remains, but the last one can't", async () => {
      await t.asUser(shivam);
      await t.db.query("select public.set_owner('shivam@example.com', false)");
      await t.asOwner();
      expect(await owners()).toEqual(["siddhesh@example.com"]);
      await t.asUser(siddhesh);
      await expect(t.db.query("select public.set_owner('siddhesh@example.com', false)")).rejects.toThrow(/at least one owner/);
      await t.asUser(shivam);
      await expect(t.db.query("select public.set_owner('siddhesh@example.com', false)")).rejects.toThrow(/Only an owner/);
    });

    it("gives the new owner the owner's powers: removing admins", async () => {
      await t.asUser(siddhesh);
      expect((await t.db.query<{ my_role: string }>("select public.my_role()")).rows[0]?.my_role).toBe("owner");
      await t.db.query("delete from public.admin_emails where email = 'helper@example.com'");
      await t.asOwner();
      expect((await t.db.query("select email from public.admin_emails order by email")).rows).toEqual([
        { email: "shivam@example.com" },
        { email: "siddhesh@example.com" },
      ]);
    });

    it("says so for an email that isn't on the team", async () => {
      await t.asUser(siddhesh);
      await expect(t.db.query("select public.set_owner('nobody@example.com', true)")).rejects.toThrow(/not on the team/);
    });
  });
});
