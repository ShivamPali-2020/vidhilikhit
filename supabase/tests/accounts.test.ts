import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * Row-level security and triggers of `20261026120000_accounts.sql`, run
 * against real Postgres (PGlite). Each block states who may see or change what.
 */
describe("accounts migration", () => {
  let t: TestDatabase;
  const count = async (sql: string, params: unknown[] = []) =>
    Number((await t.db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]?.n);

  beforeAll(async () => {
    t = await createTestDatabase();
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("profiles", () => {
    it("are created with the account, taking the name and language it signed up with", async () => {
      const id = await t.createUser("Asha@Example.com", { meta: { full_name: "  Asha Kulkarni ", locale: "mr" } });
      await t.asOwner();
      const { rows } = await t.db.query("select email, full_name, locale from public.profiles where id = $1", [id]);
      expect(rows[0]).toEqual({ email: "asha@example.com", full_name: "Asha Kulkarni", locale: "mr" });
    });

    it("fall back to English and a trimmed name when the sign-up data is odd", async () => {
      const id = await t.createUser("odd@example.com", { meta: { name: "x".repeat(200), locale: "fr" } });
      await t.asOwner();
      const { rows } = await t.db.query<{ locale: string; length: number }>(
        "select locale, char_length(full_name) as length from public.profiles where id = $1",
        [id],
      );
      expect(rows[0]).toEqual({ locale: "en", length: 80 });
    });

    it("are visible and editable only by their owner, and only the safe columns", async () => {
      const ravi = await t.createUser("ravi@example.com");
      const meera = await t.createUser("meera@example.com");
      await t.asUser(ravi);
      expect(await count("select 1 from public.profiles")).toBe(1);
      await t.db.query("update public.profiles set full_name = 'Ravi', phone = '+91 98765 43210', locale = 'hi' where id = $1", [ravi]);
      await t.db.query("update public.profiles set full_name = 'Hacked' where id = $1", [meera]);
      await expect(t.db.query("update public.profiles set email = 'x@y.z' where id = $1", [ravi])).rejects.toThrow(/permission denied/);
      await t.asOwner();
      const { rows } = await t.db.query<{ full_name: string }>("select full_name from public.profiles where id = $1", [meera]);
      expect(rows[0]?.full_name).toBe("");
    });

    it("reject a phone number with letters in it", async () => {
      const id = await t.createUser("phone@example.com");
      await t.asUser(id);
      await expect(t.db.query("update public.profiles set phone = 'call me' where id = $1", [id])).rejects.toThrow(/check constraint/);
    });

    it("follow an email change", async () => {
      const id = await t.createUser("old@example.com");
      await t.asOwner();
      await t.db.query("update auth.users set email = 'New@Example.com' where id = $1", [id]);
      const { rows } = await t.db.query<{ email: string }>("select email from public.profiles where id = $1", [id]);
      expect(rows[0]?.email).toBe("new@example.com");
    });
  });

  describe("visitors who aren't signed in", () => {
    it("can read nothing at all", async () => {
      await t.asAnon();
      for (const table of ["profiles", "bookings", "booking_events", "saved_kundlis", "admin_emails"]) {
        await expect(t.db.query(`select * from public.${table}`)).rejects.toThrow(/permission denied/);
      }
      await expect(t.db.query("select public.claim_my_bookings()")).rejects.toThrow(/permission denied/);
    });
  });

  describe("guest bookings", () => {
    it("join an account once its email is proven, never before", async () => {
      const booking = await t.createBooking("guest@example.com");
      const id = await t.createUser("Guest@Example.com", { confirmed: false });
      await t.asOwner();
      expect((await t.db.query("select user_id from public.bookings where id = $1", [booking])).rows[0]).toEqual({ user_id: null });
      await t.db.query("update auth.users set email_confirmed_at = now() where id = $1", [id]);
      expect((await t.db.query("select user_id from public.bookings where id = $1", [booking])).rows[0]).toEqual({ user_id: id });
    });

    it("join at once when the account starts verified (Google)", async () => {
      const booking = await t.createBooking("google@example.com");
      const id = await t.createUser("google@example.com");
      await t.asOwner();
      expect((await t.db.query("select user_id from public.bookings where id = $1", [booking])).rows[0]).toEqual({ user_id: id });
    });

    it("made later are picked up by claim_my_bookings, which never takes someone else's", async () => {
      const id = await t.createUser("later@example.com");
      const other = await t.createUser("someone@example.com");
      const guest = await t.createBooking("later@example.com");
      const owned = await t.createBooking("later@example.com", other);
      await t.asUser(id);
      expect((await t.db.query<{ n: number }>("select public.claim_my_bookings() as n")).rows[0]?.n).toBe(1);
      await t.asOwner();
      const { rows } = await t.db.query<{ id: string; user_id: string }>(
        "select id, user_id from public.bookings where id in ($1, $2)",
        [guest, owned],
      );
      expect(Object.fromEntries(rows.map((row) => [row.id, row.user_id]))).toEqual({ [guest]: id, [owned]: other });
    });

    it("stay unclaimed for an account whose email isn't proven", async () => {
      const id = await t.createUser("unproven@example.com", { confirmed: false });
      await t.createBooking("unproven@example.com");
      await t.asUser(id);
      expect((await t.db.query<{ n: number }>("select public.claim_my_bookings() as n")).rows[0]?.n).toBe(0);
    });

    it("can't be attached by calling the internal function directly", async () => {
      const id = await t.createUser("sneaky@example.com");
      await t.asUser(id);
      await expect(t.db.query("select public.attach_guest_bookings($1, 'guest@example.com')", [id])).rejects.toThrow(/permission denied/);
    });
  });

  describe("bookings", () => {
    it("are visible to their owner only, with their history, and can't be written from the website", async () => {
      const priya = await t.createUser("priya@example.com");
      const kiran = await t.createUser("kiran@example.com");
      const mine = await t.createBooking("priya@example.com", priya);
      await t.createBooking("kiran@example.com", kiran);
      await t.asOwner();
      await t.db.query("insert into public.booking_events (booking_id, kind, to_status) values ($1, 'created', 'held')", [mine]);
      await t.asUser(priya);
      expect(await count("select 1 from public.bookings")).toBe(1);
      expect(await count("select 1 from public.booking_events")).toBe(1);
      await expect(t.db.query("update public.bookings set status = 'confirmed' where id = $1", [mine])).rejects.toThrow(/permission denied/);
      await expect(
        t.db.query(
          "insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise) values ('x', now(), now() + interval '1 hour', 'P', 'priya@example.com', 0)",
        ),
      ).rejects.toThrow(/permission denied/);
    });

    it("get a readable reference like VL-7K3Q9M", async () => {
      const id = await t.createBooking("ref@example.com");
      await t.asOwner();
      const { rows } = await t.db.query<{ reference: string }>("select reference from public.bookings where id = $1", [id]);
      expect(rows[0]?.reference).toMatch(/^VL-[2-9A-HJ-NP-Z]{6}$/);
    });
  });

  describe("admins", () => {
    it("see every booking and profile once their listed email is proven", async () => {
      const admin = await t.createUser("helper@example.com");
      const pending = await t.createUser("pending-admin@example.com", { confirmed: false });
      await t.asOwner();
      await t.db.query("insert into public.admin_emails (email) values ('helper@example.com'), ('pending-admin@example.com')");
      const total = await count("select 1 from public.bookings");
      await t.asUser(admin);
      expect(await count("select 1 from public.bookings")).toBe(total);
      expect(await count("select 1 from public.profiles")).toBeGreaterThan(1);
      expect((await t.db.query("select public.my_role() as role")).rows[0]).toEqual({ role: "admin" });
      await t.asUser(pending);
      expect(await count("select 1 from public.bookings")).toBe(0);
      expect((await t.db.query("select public.my_role() as role")).rows[0]).toEqual({ role: "client" });
    });

    it("are managed by the owner alone, who can't create another owner from the website", async () => {
      const owner = await t.createUser("siddhesh@example.com");
      const admin = await t.createUser("assistant@example.com");
      const client = await t.createUser("client@example.com");
      await t.asOwner();
      await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('assistant@example.com', false)");

      await t.asUser(owner);
      expect((await t.db.query("select public.my_role() as role")).rows[0]).toEqual({ role: "owner" });
      await t.db.query("insert into public.admin_emails (email) values ('new-helper@example.com')");
      await expect(t.db.query("insert into public.admin_emails (email, is_owner) values ('second-owner@example.com', true)")).rejects.toThrow(
        /row-level security/,
      );
      await t.db.query("delete from public.admin_emails where email = 'new-helper@example.com'");
      await t.db.query("delete from public.admin_emails where email = 'siddhesh@example.com'");

      await t.asUser(admin);
      await expect(t.db.query("insert into public.admin_emails (email) values ('friend@example.com')")).rejects.toThrow(/row-level security/);

      await t.asUser(client);
      expect(await count("select 1 from public.admin_emails")).toBe(0);
      expect((await t.db.query("select public.my_role() as role")).rows[0]).toEqual({ role: "client" });

      await t.asOwner();
      expect(await count("select 1 from public.admin_emails where email in ('siddhesh@example.com', 'new-helper@example.com')")).toBe(1);
    });
  });

  describe("saved kundlis", () => {
    const birth = JSON.stringify({
      name: "Asha",
      date: "1990-05-12",
      time: "14:30",
      place: { name: "Pune", latitude: 18.52, longitude: 73.86, timeZone: "Asia/Kolkata" },
    });

    it("belong to the person who saved them", async () => {
      const asha = await t.createUser("asha.k@example.com");
      const vikram = await t.createUser("vikram@example.com");
      await t.asUser(asha);
      await t.db.query("insert into public.saved_kundlis (label, birth) values ('Me', $1)", [birth]);
      await expect(t.db.query("insert into public.saved_kundlis (user_id, label, birth) values ($1, 'Not mine', $2)", [vikram, birth])).rejects.toThrow(
        /row-level security/,
      );
      await t.asUser(vikram);
      expect(await count("select 1 from public.saved_kundlis")).toBe(0);
      await t.db.query("delete from public.saved_kundlis");
      await t.asUser(asha);
      expect(await count("select 1 from public.saved_kundlis")).toBe(1);
      await t.db.query("update public.saved_kundlis set label = 'My chart'");
      expect((await t.db.query("select label from public.saved_kundlis")).rows[0]).toEqual({ label: "My chart" });
    });

    it("must hold real birth details", async () => {
      const id = await t.createUser("bad-birth@example.com");
      await t.asUser(id);
      await expect(t.db.query("insert into public.saved_kundlis (label, birth) values ('X', '{\"name\": \"no date\"}')")).rejects.toThrow(
        /check constraint/,
      );
    });

    it("stop at 100 per account", async () => {
      const id = await t.createUser("collector@example.com");
      await t.asOwner();
      await t.db.query("insert into public.saved_kundlis (user_id, label, birth) select $1, 'K' || n, $2 from generate_series(1, 100) n", [id, birth]);
      await t.asUser(id);
      await expect(t.db.query("insert into public.saved_kundlis (label, birth) values ('One more', $1)", [birth])).rejects.toThrow(/saved_kundli_limit/);
    });
  });
});
