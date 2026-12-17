import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * Clients live in their profile only (`20261224090000_clients_in_profiles.sql`,
 * replacing `20261215090000_clients.sql`'s separate table): a client the team
 * adds gets an account (made by the backend) whose profile says who added
 * them; the Clients list, the pickers and Insights read profiles; and each
 * profile's name and phone show on its sign-in account (Authentication → Users).
 */
describe("clients", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let asha: string;

  const birth = { name: "Meera", date: "1990-04-12", time: "06:45", place: { name: "Pusad", latitude: 19.9, longitude: 77.57, timeZone: "Asia/Kolkata" } };

  /** A client added the way the backend adds one: an account (Supabase Auth's admin API), then its profile filled and marked added as it was made. */
  const addClient = async (email: string, extra: { name?: string; phone?: string } = {}) => {
    const id = await t.createUser(email, { meta: { full_name: extra.name ?? "Meera Joshi", locale: "mr" } });
    await t.asOwner();
    await t.db.query(
      "update public.profiles set phone = $2, gender = 'female', birth_details = $3, added_by = $4, added_by_name = 'Siddhesh', added_at = created_at where id = $1",
      [id, extra.phone ?? "+919800000001", JSON.stringify(birth), owner],
    );
    return id;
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

  /** The sign-in account as Authentication → Users shows it. */
  const signIn = async (id: string) => {
    await t.asOwner();
    return (await t.db.query<{ name: string | null; full_name: string | null; phone: string | null }>(
      "select raw_user_meta_data ->> 'name' as name, raw_user_meta_data ->> 'full_name' as full_name, phone from auth.users where id = $1",
      [id],
    )).rows[0]!;
  };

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
    await t.db.exec(
      "delete from public.client_subscriptions; delete from public.bookings; delete from auth.users where email not in ('siddhesh@example.com', 'helper@example.com', 'asha@example.com');",
    );
  });

  it("an added client is their profile: the team reads it, other clients and visitors don't, and nobody marks themselves added", async () => {
    const meera = await addClient("meera@example.com");
    await t.asUser(team);
    expect((await t.db.query("select email, full_name, locale, added_by_name from public.profiles where id = $1", [meera])).rows).toEqual([
      { email: "meera@example.com", full_name: "Meera Joshi", locale: "mr", added_by_name: "Siddhesh" },
    ]);
    await t.asUser(asha);
    expect((await t.db.query("select email from public.profiles where id = $1", [meera])).rows).toEqual([]);
    await expect(t.db.query("update public.profiles set added_by = $1 where id = $1", [asha])).rejects.toThrow(/permission denied/);
    await t.asAnon();
    await expect(t.db.query("select email from public.profiles")).rejects.toThrow(/permission denied/);
  });

  it("lists those added and those with a plan alongside those who booked, with no sessions yet", async () => {
    await addClient("meera@example.com");
    await booked("ravi@example.com");
    // An account that was never added and never booked isn't a client.
    await t.createUser("browsing@example.com", { meta: { full_name: "Just Browsing" } });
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
    expect(await list("just browsing")).toEqual([]);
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

  it("those added can be picked for tags and campaigns", async () => {
    await addClient("meera@example.com");
    await t.asUser(owner);
    const people = (await t.db.query<{ email: string; name: string; answer: string }>("select * from public.dashboard_people(null, null, null, false, 50, 0)")).rows;
    expect(people).toContainEqual(expect.objectContaining({ email: "meera@example.com", name: "Meera Joshi", answer: "notAsked" }));
    expect(people.map((person) => person.email)).not.toContain("asha@example.com");
  });

  it("says whether an account was ever signed in to, only to the team", async () => {
    await addClient("meera@example.com");
    const account = async () => (await t.db.query<{ state: string | null }>("select public.client_account('Meera@Example.com') as state")).rows[0]?.state;
    await t.asUser(team);
    expect(await account()).toBe("ready");
    await t.asOwner();
    await t.db.query("update auth.users set last_sign_in_at = now() where email = 'meera@example.com'");
    await t.asUser(team);
    expect(await account()).toBe("used");
    expect((await t.db.query("select public.client_account('nobody@example.com') as state")).rows[0]).toEqual({ state: null });
    await t.asUser(asha);
    expect(await account()).toBeNull();
  });

  it("Insights counts accounts the clients made as sign-ups, and those the team made as added", async () => {
    const counts = async () => {
      await t.asUser(owner);
      const { rows } = await t.db.query<{ data: { signups: number; added: number } }>(
        "select public.insights_clients(now() - interval '1 day', now() + interval '1 hour', now() - interval '2 days', now() - interval '1 day', 'day') as data",
      );
      return { signups: rows[0]!.data.signups, added: rows[0]!.data.added };
    };
    const before = await counts();
    await addClient("meera@example.com");
    await t.createUser("self@example.com");
    expect(await counts()).toEqual({ signups: before.signups + 1, added: before.added + 1 });
  });

  describe("their sign-in account (Authentication → Users)", () => {
    it("shows the profile's name and phone, kept in step as the profile changes", async () => {
      const meera = await addClient("meera@example.com");
      expect(await signIn(meera)).toEqual({ name: "Meera Joshi", full_name: "Meera Joshi", phone: "919800000001" });

      await t.asUser(meera);
      await t.db.query("update public.profiles set full_name = 'Meera S. Joshi', phone = '98765 43210' where id = $1", [meera]);
      // A 10-digit number saved without a code is Indian.
      expect(await signIn(meera)).toEqual({ name: "Meera S. Joshi", full_name: "Meera S. Joshi", phone: "919876543210" });

      await t.asUser(meera);
      await t.db.query("update public.profiles set full_name = '', phone = '' where id = $1", [meera]);
      // No number: none on the account. No name: the last one stays.
      expect(await signIn(meera)).toEqual({ name: "Meera S. Joshi", full_name: "Meera S. Joshi", phone: null });
    });

    it("gives a shared number to the first account only, and never stops the second from saving it", async () => {
      const mother = await addClient("mother@example.com", { name: "Sunita Joshi", phone: "+919800000009" });
      const child = await addClient("child@example.com", { name: "Meera Joshi", phone: "+919800000009" });
      expect((await signIn(mother)).phone).toBe("919800000009");
      expect((await signIn(child)).phone).toBeNull();
      await t.asOwner();
      expect((await t.db.query("select phone from public.profiles where id = $1", [child])).rows[0]).toEqual({ phone: "+919800000009" });

      // The first one changes theirs: the second gets it the next time their profile is saved.
      await t.asUser(mother);
      await t.db.query("update public.profiles set phone = '+919800000010' where id = $1", [mother]);
      await t.asUser(child);
      await t.db.query("update public.profiles set phone = '+919800000009' where id = $1", [child]);
      expect((await signIn(child)).phone).toBe("919800000009");
    });

    it("leaves Google's name alone until the profile has one", async () => {
      const id = await t.createUser("google@example.com", { meta: { full_name: "Kisan Gawali", name: "Kisan Gawali", avatar_url: "https://example.com/k.png" } });
      expect(await signIn(id)).toEqual({ name: "Kisan Gawali", full_name: "Kisan Gawali", phone: null });
      await t.asOwner();
      expect((await t.db.query<{ avatar: string }>("select raw_user_meta_data ->> 'avatar_url' as avatar from auth.users where id = $1", [id])).rows[0]?.avatar).toBe(
        "https://example.com/k.png",
      );
    });
  });

  it("joins guest bookings to the account once the email is proven, as before", async () => {
    const bookingId = await t.createBooking("late@example.com");
    const id = await t.createUser("late@example.com", { confirmed: false });
    await t.asOwner();
    expect((await t.db.query("select user_id from public.bookings where id = $1", [bookingId])).rows[0]).toEqual({ user_id: null });
    await t.db.query("update auth.users set email_confirmed_at = now() where id = $1", [id]);
    expect((await t.db.query("select user_id from public.bookings where id = $1", [bookingId])).rows[0]).toEqual({ user_id: id });
  });

  describe("the retired clients table (20270106090000_drop_clients.sql)", () => {
    const dropClients = readFileSync(new URL("../migrations/20270106090000_drop_clients.sql", import.meta.url), "utf8");

    it("is gone, and no database function reads it", async () => {
      await t.asOwner();
      expect((await t.db.query("select to_regclass('public.clients') as t")).rows[0]).toEqual({ t: null });
      const readers = await t.db.query<{ name: string }>(
        `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.prosrc ~* '(public\\.clients\\M|\\m(from|join|into|update)\\s+clients\\M)'`,
      );
      expect(readers.rows).toEqual([]);
    });

    it("is dropped only once empty, so a client still waiting for an account is never lost", async () => {
      await t.asOwner();
      await t.db.query("create table public.clients (email text primary key)");
      await t.db.query("insert into public.clients values ('waiting@example.com')");
      await expect(t.db.exec(dropClients)).rejects.toThrow(/still has 1 saved client/);
      expect((await t.db.query("select count(*)::int as n from public.clients")).rows[0]).toEqual({ n: 1 });
      await t.db.query("delete from public.clients");
      await t.db.exec(dropClients);
      expect((await t.db.query("select to_regclass('public.clients') as t")).rows[0]).toEqual({ t: null });
      // Run again (already gone): nothing to do.
      await t.db.exec(dropClients);
    });
  });
});
