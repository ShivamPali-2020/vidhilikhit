import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261215090000_clients.sql`: clients the team adds (the team reads them,
 * only the backend writes), the Clients list and the pickers including those
 * added or holding a plan, and a proven account's profile filled from the
 * record once.
 */
describe("clients", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let asha: string;

  const birth = { name: "Meera", date: "1990-04-12", time: "06:45", place: { name: "Pusad", latitude: 19.9, longitude: 77.57, timeZone: "Asia/Kolkata" } };

  /** A client added the way the backend adds one. */
  const addClient = async (email: string, extra: { name?: string; phone?: string; gender?: string | null; birth?: object | null } = {}) => {
    await t.asOwner();
    await t.db.query("insert into public.clients (email, name, phone, locale, gender, birth_details, added_by) values ($1, $2, $3, 'mr', $4, $5, $6)", [
      email,
      extra.name ?? "Meera Joshi",
      extra.phone ?? "+919800000001",
      extra.gender === undefined ? "female" : extra.gender,
      extra.birth === undefined ? JSON.stringify(birth) : extra.birth === null ? null : JSON.stringify(extra.birth),
      owner,
    ]);
  };

  /** A paid request (unpaid ones never count as a client's booking). */
  const booked = async (email: string) => {
    const id = await t.createBooking(email);
    await t.asOwner();
    await t.db.query("update public.bookings set status = 'awaiting_approval' where id = $1", [id]);
  };

  const list = async (query: string | null = null) =>
    (
      await t.db.query<{ email: string; name: string; phone: string; locale: string; bookings: number; sessions: number; first_booked: string | null; total: number }>(
        "select * from public.dashboard_clients($1, 'recent', 'all', null, 50, 0)",
        [query],
      )
    ).rows;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    asha = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', '', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });
  beforeEach(async () => {
    await t.asOwner();
    await t.db.exec("delete from public.clients; delete from public.client_subscriptions; delete from public.bookings;");
  });

  it("the team reads them; nobody writes them from the website, and clients and visitors see none", async () => {
    await addClient("meera@example.com");
    await t.asUser(team);
    expect((await t.db.query("select email, name, locale from public.clients")).rows).toEqual([{ email: "meera@example.com", name: "Meera Joshi", locale: "mr" }]);
    await expect(t.db.query("insert into public.clients (email, name) values ('x@example.com', 'X')")).rejects.toThrow(/permission denied/);
    await t.asUser(owner);
    await expect(t.db.query("update public.clients set name = 'Changed'")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("delete from public.clients")).rejects.toThrow(/permission denied/);
    await t.asUser(asha);
    expect((await t.db.query("select email from public.clients")).rows).toEqual([]);
    await t.asAnon();
    await expect(t.db.query("select email from public.clients")).rejects.toThrow(/permission denied/);
  });

  it("keeps emails lowercase, a name, and a valid number, language and gender", async () => {
    await t.asOwner();
    await expect(t.db.query("insert into public.clients (email, name) values ('Meera@Example.com', 'Meera')")).rejects.toThrow(/check/);
    await expect(t.db.query("insert into public.clients (email, name) values ('meera@example.com', '  ')")).rejects.toThrow(/check/);
    await expect(t.db.query("insert into public.clients (email, name, phone) values ('meera@example.com', 'Meera', 'call me')")).rejects.toThrow(/check/);
    await expect(t.db.query("insert into public.clients (email, name, locale) values ('meera@example.com', 'Meera', 'fr')")).rejects.toThrow(/check/);
    await expect(t.db.query("insert into public.clients (email, name, gender) values ('meera@example.com', 'Meera', 'other')")).rejects.toThrow(/check/);
  });

  it("lists those added and those with a plan alongside those who booked, with no sessions yet", async () => {
    await addClient("meera@example.com");
    await booked("ravi@example.com");
    await t.asOwner();
    await t.db.query(
      `insert into public.client_subscriptions (email, contact_name, locale, snapshot, starts_at, ends_at, status, source, paid_by, amount_paise)
       values ('neha@example.com', 'Neha Rao', 'hi', '{"name":{"en":"Gold"},"lines":[],"validity":{"count":6,"unit":"months"}}', now(), now() + interval '180 days', 'active', 'assigned', 'free', 0)`,
    );

    await t.asUser(team);
    const rows = await list();
    expect(rows.map((row) => row.email).sort()).toEqual(["meera@example.com", "neha@example.com", "ravi@example.com"]);
    expect(rows[0]?.total).toBe(3);
    expect(rows.find((row) => row.email === "meera@example.com")).toMatchObject({ name: "Meera Joshi", phone: "+919800000001", locale: "mr", bookings: 0, sessions: 0 });
    expect(rows.find((row) => row.email === "meera@example.com")?.first_booked).not.toBeNull();
    expect(rows.find((row) => row.email === "neha@example.com")).toMatchObject({ name: "Neha Rao", locale: "hi", bookings: 0 });

    // A search finds an added client by name, email or phone digits, and a plan holder by name.
    expect((await list("meera j")).map((row) => row.email)).toEqual(["meera@example.com"]);
    expect((await list("98000 00001")).map((row) => row.email)).toEqual(["meera@example.com"]);
    expect((await list("neha rao")).map((row) => row.email)).toEqual(["neha@example.com"]);
    expect(await list("nobody")).toEqual([]);
  });

  it("someone added who then books shows once, with their latest booking's details", async () => {
    await addClient("meera@example.com");
    await booked("meera@example.com");
    await t.asUser(owner);
    const rows = await list();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: "meera@example.com", name: "Guest", bookings: 1 });
  });

  it("those added or with a plan can be picked for tags and campaigns", async () => {
    await addClient("meera@example.com");
    await t.asUser(owner);
    const people = (await t.db.query<{ email: string; name: string; answer: string }>("select * from public.dashboard_people(null, null, null, false, 50, 0)")).rows;
    expect(people).toContainEqual(expect.objectContaining({ email: "meera@example.com", name: "Meera Joshi", answer: "notAsked" }));
  });

  describe("their account", () => {
    const profile = async (id: string) => {
      await t.asOwner();
      return (await t.db.query<{ full_name: string; phone: string; gender: string | null; birth_details: object | null }>("select full_name, phone, gender, birth_details from public.profiles where id = $1", [id])).rows[0]!;
    };

    it("is filled from the record once the email is proven, and only once", async () => {
      await addClient("new1@example.com");
      const id = await t.createUser("new1@example.com");
      // The triggers ran before the profile existed, so the account page's claim fills it.
      await t.asUser(id);
      await t.db.query("select public.claim_my_bookings()");
      expect(await profile(id)).toMatchObject({ full_name: "Meera Joshi", phone: "+919800000001", gender: "female", birth_details: birth });
      await t.asOwner();
      expect((await t.db.query<{ filled_profile_at: string | null }>("select filled_profile_at from public.clients where email = 'new1@example.com'")).rows[0]?.filled_profile_at).not.toBeNull();

      // Cleared by the client later: never filled again.
      await t.db.query("update public.profiles set phone = '' where id = $1", [id]);
      await t.asUser(id);
      await t.db.query("select public.claim_my_bookings()");
      expect((await profile(id)).phone).toBe("");
    });

    it("never overwrites what the client set themselves", async () => {
      await addClient("new2@example.com");
      const id = await t.createUser("new2@example.com", { meta: { full_name: "Meera J" } });
      await t.asOwner();
      await t.db.query("update public.profiles set phone = '+919811111111', gender = 'female' where id = $1", [id]);
      await t.asUser(id);
      await t.db.query("select public.claim_my_bookings()");
      expect(await profile(id)).toMatchObject({ full_name: "Meera J", phone: "+919811111111", gender: "female", birth_details: birth });
    });

    it("waits until the email is proven", async () => {
      await addClient("new3@example.com");
      const id = await t.createUser("new3@example.com", { confirmed: false });
      expect((await profile(id)).phone).toBe("");
      await t.asOwner();
      await t.db.query("update auth.users set email_confirmed_at = now() where id = $1", [id]);
      // Proven now (the sign-in code used): filled by the trigger, the profile already being there.
      expect((await profile(id)).phone).toBe("+919800000001");
    });

    it("leaves accounts with no record alone", async () => {
      const id = await t.createUser("plain@example.com");
      await t.asUser(id);
      await t.db.query("select public.claim_my_bookings()");
      expect(await profile(id)).toMatchObject({ phone: "", gender: null, birth_details: null });
    });
  });
});
