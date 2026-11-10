import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261101140000_team_role.sql`: team members run sessions and the website
 * without seeing money (payments, refunds, booking amounts), prices, business
 * details or the team; owners see everything; clients see their own.
 */
describe("owner and team roles", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  let booking: string;
  let payment: string;

  const count = async (sql: string, params: unknown[] = []) =>
    Number((await t.db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]?.n);

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("assistant@example.com");
    client = await t.createUser("client@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('assistant@example.com', false)");
    booking = await t.createBooking("client@example.com", client);
    const { rows } = await t.db.query<{ id: string }>(
      "insert into public.payments (booking_id, provider_order_id, amount_paise, status) values ($1, 'order_client', 219900, 'captured') returning id",
      [booking],
    );
    payment = rows[0]?.id ?? "";
    await t.db.query("insert into public.refunds (payment_id, amount_paise, status) values ($1, 50000, 'processed')", [payment]);
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("money", () => {
    it("shows payments and refunds to owners and the booking's client, never to the team", async () => {
      await t.asUser(owner);
      expect(await count("select 1 from public.payments")).toBe(1);
      expect(await count("select 1 from public.refunds")).toBe(1);
      await t.asUser(client);
      expect(await count("select 1 from public.payments")).toBe(1);
      expect(await count("select 1 from public.refunds")).toBe(1);
      await t.asUser(team);
      expect(await count("select 1 from public.payments")).toBe(0);
      expect(await count("select 1 from public.refunds")).toBe(0);
    });

    it("keeps the amount column from everyone on the website, while the rest of a booking stays readable", async () => {
      for (const user of [owner, team, client]) {
        await t.asUser(user);
        await expect(t.db.query("select amount_paise from public.bookings")).rejects.toThrow(/permission denied/);
        await expect(t.db.query("select * from public.bookings")).rejects.toThrow(/permission denied/);
      }
      await t.asUser(team);
      const { rows } = await t.db.query("select reference, status, paid_by, contact_name from public.bookings where id = $1", [booking]);
      expect(rows).toHaveLength(1);
    });

    it("gives amounts through booking_amounts(): all to owners, a client's own to them, none to the team", async () => {
      const other = await t.createBooking("walk-in@example.com");
      const amounts = "select id, amount_paise from public.booking_amounts($1::uuid[]) order by id";
      await t.asUser(owner);
      expect(await count(amounts, [[booking, other]])).toBe(2);
      await t.asUser(client);
      expect((await t.db.query(amounts, [[booking, other]])).rows).toEqual([{ id: booking, amount_paise: 219900 }]);
      await t.asUser(team);
      expect(await count(amounts, [[booking, other]])).toBe(0);
      await t.asAnon();
      await expect(t.db.query(amounts, [[booking]])).rejects.toThrow(/permission denied/);
    });

    it("records why a payment failed", async () => {
      await t.asOwner();
      await t.db.query("update public.payments set failure_reason = 'Declined by the bank', failed_at = now() where id = $1", [payment]);
      await expect(t.db.query("update public.payments set failure_reason = $2 where id = $1", [payment, "x".repeat(301)])).rejects.toThrow(/check constraint/);
      await t.asUser(client);
      expect((await t.db.query("select failure_reason from public.payments")).rows).toEqual([{ failure_reason: "Declined by the bank" }]);
    });
  });

  describe("website content", () => {
    it("lets the team edit words, pages and menus, but not prices or business details", async () => {
      await t.asUser(team);
      await t.db.query(`insert into public.site_content (key, draft) values ('services:en', '{"items":{}}'), ('layout:home', '{}'), ('pages', '{}')`);
      await expect(t.db.query(`insert into public.site_content (key, draft) values ('services', '{"items":{}}')`)).rejects.toThrow(/row-level security/);
      await expect(t.db.query(`insert into public.site_content (key, draft) values ('site', '{}')`)).rejects.toThrow(/row-level security/);

      await t.asUser(owner);
      await t.db.query(`insert into public.site_content (key, draft) values ('services', '{"items":{"prasna-analysis":{"priceInr":1799}}}'), ('site', '{}')`);
      await t.asUser(team);
      await t.db.query(`update public.site_content set draft = '{"items":{"prasna-analysis":{"priceInr":1}}}' where key = 'services'`);
      await t.db.query(`update public.site_content set draft = '{"hidden":["about"]}' where key = 'pages'`);
      await t.asOwner();
      expect((await t.db.query("select draft from public.site_content where key = 'services'")).rows[0]).toEqual({
        draft: { items: { "prasna-analysis": { priceInr: 1799 } } },
      });
      expect((await t.db.query("select draft from public.site_content where key = 'pages'")).rows[0]).toEqual({ draft: { hidden: ["about"] } });
    });

    it("leaves how clients book to the owners", async () => {
      await t.asUser(team);
      await expect(t.db.query(`insert into public.site_content (key, draft) values ('booking', '{"mode":"online"}')`)).rejects.toThrow(/row-level security/);
      await t.asUser(owner);
      await t.db.query(`insert into public.site_content (key, draft) values ('booking', '{"mode":"whatsapp"}')`);
      await t.asUser(team);
      await t.db.query(`update public.site_content set draft = '{"mode":"online"}' where key = 'booking'`);
      await t.asOwner();
      expect((await t.db.query("select draft from public.site_content where key = 'booking'")).rows[0]).toEqual({ draft: { mode: "whatsapp" } });
      await t.asUser(owner);
      await t.db.query(`update public.site_content set draft = '{"mode":"online"}' where key = 'booking'`);
      await t.asOwner();
      expect((await t.db.query("select draft from public.site_content where key = 'booking'")).rows[0]).toEqual({ draft: { mode: "online" } });
      await expect(t.db.query(`insert into public.site_content (key, draft) values ('payments', '{}')`)).rejects.toThrow(/site_content_known_keys/);
    });
  });

  describe("the team list", () => {
    it("is the owners' alone: the team neither sees nor changes it", async () => {
      await t.asUser(team);
      expect(await count("select 1 from public.admin_emails")).toBe(0);
      expect(await count("select 1 from public.team()")).toBe(0);
      await t.db.query("update public.admin_emails set name = 'Priya', notify = true where email = 'assistant@example.com'");
      await t.asUser(owner);
      expect(await count("select 1 from public.team()")).toBe(2);
      await t.db.query("update public.admin_emails set name = 'Priya' where email = 'assistant@example.com'");
      await t.asOwner();
      expect((await t.db.query("select name, notify from public.admin_emails where email = 'assistant@example.com'")).rows[0]).toEqual({ name: "Priya", notify: null });
    });

    it("still knows who is who", async () => {
      await t.asUser(team);
      expect((await t.db.query<{ my_role: string }>("select public.my_role()")).rows[0]?.my_role).toBe("admin");
      await t.asUser(owner);
      expect((await t.db.query<{ my_role: string }>("select public.my_role()")).rows[0]?.my_role).toBe("owner");
    });
  });
});
