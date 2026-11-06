import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261107120000_lists_at_scale.sql`: the dashboard's lists, counts and
 * campaign audiences come from the database a page at a time, past the API's
 * 1,000-row limit, with money and email answers for owners only.
 *
 * Seeded with 1,200 clients, 2,412 bookings, 1,500 subscribers and a tag of
 * 1,100: every list is bigger than one API response.
 */
describe("lists at scale", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  let tag: string;
  let offer: string;
  let campaign: string;

  const rows = async <T>(sql: string, params: unknown[] = []) => (await t.db.query<T>(sql, params)).rows;
  const one = async <T>(sql: string, params: unknown[] = []) => (await rows<T>(sql, params))[0] as T;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("assistant@example.com");
    client = await t.createUser("c0001@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('assistant@example.com', false)");
    offer = (await one<{ id: string }>("insert into public.offers (name, kind, discount_type, percent, starts_at) values ('Diwali offer', 'sale', 'percent', 10, now() - interval '1 day') returning id")).id;

    // Two bookings per client (one after the other, so never both unfinished), each in its own hour: completed (paid ₹1,000 online), confirmed to come,
    // a request, cancelled, or an unfinished payment (left out of every list).
    await t.db.query(`
      insert into public.bookings (service_slug, starts_at, ends_at, status, confirm_by, contact_name, contact_email, contact_phone, amount_paise, created_at)
      select 'match-making',
             case when i % 5 in (1, 2) then now() + make_interval(hours => i) else now() - make_interval(hours => i) end,
             case when i % 5 in (1, 2) then now() + make_interval(hours => i, mins => 30) else now() - make_interval(hours => i) + interval '30 minutes' end,
             (array['completed', 'confirmed', 'awaiting_approval', 'cancelled', 'held'])[i % 5 + 1]::public.booking_status,
             case when i % 5 = 2 then now() + interval '1 hour' end,
             'Client ' || lpad(((i - 1) / 2 + 1)::text, 4, '0'),
             'c' || lpad(((i - 1) / 2 + 1)::text, 4, '0') || '@example.com',
             '+91 98' || lpad(i::text, 8, '0'),
             100000,
             now() - make_interval(hours => 5000 - i)
        from generate_series(1, 2400) i
    `);
    await t.db.query("update public.bookings set offer_id = $1, offer_label = 'Diwali offer', offer_discount_paise = 10000 where status = 'completed' and starts_at > now() - interval '50 hours'", [offer]);
    await t.db.query(`
      insert into public.payments (booking_id, provider_order_id, amount_paise, status)
      select id, 'order_' || id, 100000, 'captured' from public.bookings where status = 'completed'
    `);
    // Client 0001: twelve more sessions held (Loyal).
    await t.db.query(`
      insert into public.bookings (service_slug, starts_at, ends_at, status, contact_name, contact_email, amount_paise, paid_by)
      select 'career-consultation', now() - make_interval(days => 400 + i), now() - make_interval(days => 400 + i) + interval '25 minutes', 'completed', 'Client 0001', 'c0001@example.com', 50000, 'outside'
        from generate_series(1, 12) i
    `);
    // 1,100 clients said yes, 50 said no, and 350 people subscribed without booking.
    await t.db.query(`
      insert into public.email_subscribers (email, name, locale, subscribed, changed_by)
      select 'c' || lpad(i::text, 4, '0') || '@example.com', 'Client ' || lpad(i::text, 4, '0'), 'en', i <= 1100, 'booking' from generate_series(1, 1150) i
      union all
      select 'reader' || i || '@example.com', 'Reader ' || i, 'mr', true, 'account' from generate_series(1, 350) i
    `);
    tag = (await one<{ id: string }>("insert into public.client_tags (name) values ('Family') returning id")).id;
    await t.db.query("insert into public.client_tag_members (tag_id, email) select $1, 'c' || lpad(i::text, 4, '0') || '@example.com' from generate_series(1, 1100) i", [tag]);
    campaign = (await one<{ id: string }>("insert into public.email_campaigns (subject, body) values ('Diwali', 'Hello') returning id")).id;
    await t.db.query(`
      insert into public.email_campaign_sends (campaign_id, email, status, sent_at, name)
      select $1, 'c' || lpad(i::text, 4, '0') || '@example.com', case when i <= 1300 then 'sent' when i <= 1350 then 'failed' else 'queued' end,
             case when i <= 1350 then now() - make_interval(mins => 2000 - i) end, 'Client ' || i
        from generate_series(1, 1450) i
    `, [campaign]);
  }, 120_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("bookings", () => {
    it("counts each tab and pages through one past the API's limit, in order, each booking once", async () => {
      await t.asUser(team);
      const counts = await one<{ requests: number; upcoming: number; past: number; closed: number }>("select * from public.dashboard_booking_counts()");
      expect(counts).toEqual({ requests: 480, upcoming: 480, past: 492, closed: 480 });

      const seen: string[] = [];
      let after: { at: string | null; id: string | null } = { at: null, id: null };
      for (;;) {
        const page = await rows<{ id: string; sort_at: string }>("select id, sort_at from public.dashboard_bookings('past', null, $1, $2, 200)", [after.at, after.id]);
        if (page.length === 0) break;
        seen.push(...page.map((row) => row.id));
        const last = page.at(-1)!;
        after = { at: last.sort_at, id: last.id };
      }
      expect(seen).toHaveLength(492);
      expect(new Set(seen).size).toBe(492);

      const requests = await rows<{ sort_at: string }>("select sort_at from public.dashboard_bookings('requests', null, null, null, 50)");
      expect(requests).toHaveLength(50);
      expect(requests.map((row) => row.sort_at)).toEqual([...requests.map((row) => row.sort_at)].sort());
    });

    it("finds any booking by name, email, reference or phone digits, across every tab; unfinished payments never", async () => {
      await t.asUser(team);
      const oldest = await one<{ reference: string; contact_phone: string }>("select reference, contact_phone from public.bookings where contact_email = 'c0003@example.com' order by created_at limit 1");
      expect(await rows("select id from public.dashboard_bookings('requests', 'client 0003', null, null, 50)")).toHaveLength(2);
      expect(await rows("select id from public.dashboard_bookings('requests', 'C0003@EXAMPLE', null, null, 50)")).toHaveLength(2);
      expect(await rows("select id from public.dashboard_bookings('requests', $1, null, null, 50)", [oldest.reference.toLowerCase()])).toHaveLength(1);
      expect(await rows("select id from public.dashboard_bookings('requests', $1, null, null, 50)", [oldest.contact_phone.replace("+91 ", "+91-")])).toHaveLength(1);
      expect(await rows("select id from public.dashboard_bookings('requests', 'diwali', null, null, 200)")).not.toHaveLength(0);
      expect(await rows("select id from public.dashboard_bookings('requests', '100%', null, null, 50)")).toHaveLength(0);
      const held = await one<{ contact_email: string }>("select contact_email from public.bookings where status = 'held' limit 1");
      const found = await rows<{ status: string }>("select status from public.dashboard_bookings('requests', $1, null, null, 50)", [held.contact_email]);
      expect(found.every((row) => row.status !== "held")).toBe(true);
    });

    it("refuses clients and visitors", async () => {
      await t.asUser(client);
      await expect(t.db.query("select * from public.dashboard_bookings()")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select * from public.dashboard_booking_counts()")).rejects.toThrow(/not allowed/);
      await t.asAnon();
      await expect(t.db.query("select * from public.dashboard_bookings()")).rejects.toThrow(/permission denied/);
    });
  });

  describe("clients", () => {
    it("lists every client with their sums, a page at a time; money and email answers only for owners", async () => {
      await t.asUser(owner);
      const first = await rows<{ email: string; total: number; paid_paise: number | null; answer: string | null }>("select email, total, paid_paise, answer from public.dashboard_clients(null, 'recent', 'all', null, 200, 0)");
      expect(first[0]?.total).toBe(1200);
      const all = new Set(first.map((row) => row.email));
      for (let offset = 200; offset < 1200; offset += 200) {
        for (const row of await rows<{ email: string }>("select email from public.dashboard_clients(null, 'recent', 'all', null, 200, $1)", [offset])) all.add(row.email);
      }
      expect(all.size).toBe(1200);

      const loyal = await one<{ sessions: number; bookings: number; paid_paise: number; loyal: boolean; answer: string; tag_ids: string[] }>(
        "select * from public.dashboard_clients('c0001@example.com')",
      );
      expect(loyal).toMatchObject({ sessions: 12, bookings: 14, loyal: true, answer: "yes", tag_ids: [tag] });
      // Twelve ₹500 sessions paid to Siddhesh directly (its own two, still to come, aren't paid yet).
      expect(Number(loyal.paid_paise)).toBe(600000);

      await t.asUser(team);
      const seen = await one<{ paid_paise: number | null; answer: string | null; loyal: boolean }>("select * from public.dashboard_clients('c0001@example.com')");
      expect(seen).toMatchObject({ paid_paise: null, answer: null, loyal: true });
    });

    it("searches, filters and sorts in the database", async () => {
      await t.asUser(owner);
      expect((await one<{ total: number }>("select total from public.dashboard_clients('client 0007')")).total).toBe(1);
      expect((await one<{ total: number }>("select total from public.dashboard_clients(null, 'recent', 'subscribed', null, 1)")).total).toBe(1100);
      expect((await one<{ total: number }>("select total from public.dashboard_clients(null, 'recent', 'unsubscribed', null, 1)")).total).toBe(100);
      expect((await one<{ total: number }>("select total from public.dashboard_clients(null, 'recent', 'all', $1, 1)", [tag])).total).toBe(1100);
      expect((await one<{ total: number }>("select total from public.dashboard_clients(null, 'recent', 'all', 'loyal', 1)")).total).toBe(1);
      const top = await one<{ email: string }>("select email from public.dashboard_clients(null, 'paid', 'all', null, 1)");
      expect(top.email).toBe("c0001@example.com");
      await t.asUser(team);
      // The team can't sort by money or filter by email answers: both are ignored.
      expect((await one<{ total: number }>("select total from public.dashboard_clients(null, 'paid', 'subscribed', null, 1)")).total).toBe(1200);
    });
  });

  describe("picking clients and campaign audiences", () => {
    it("pages everyone who could be picked (booked, subscribed or tagged), with the tag's members marked", async () => {
      await t.asUser(owner);
      const page = await rows<{ email: string; in_tag: boolean; total: number; everyone: number; tag_size: number }>(
        "select * from public.dashboard_people(null, null, $1, false, 50, 0)",
        [tag],
      );
      expect(page[0]).toMatchObject({ total: 1550, everyone: 1550, tag_size: 1100 });
      expect((await one<{ total: number }>("select total from public.dashboard_people(null, null, $1, true, 1, 0)", [tag])).total).toBe(1100);
      expect((await one<{ total: number }>("select total from public.dashboard_people('reader 1', null, null, false, 1, 0)")).total).toBe(111);
      expect((await one<{ total: number }>("select total from public.dashboard_people(null, array['c0001@example.com', 'reader1@example.com'], null, false, 5, 0)")).total).toBe(2);
      const emails = await one<{ e: string[] }>("select public.dashboard_people_emails(null, true) as e");
      expect(emails.e).toHaveLength(1500);
      await t.asUser(team);
      await expect(t.db.query("select * from public.dashboard_people()")).rejects.toThrow(/not allowed/);
    });

    it("works out each audience the same way for the editor and for sending, past 1,000", async () => {
      await t.asUser(owner);
      const summary = async (audience: string, tagId: string | null = null, chosen: string[] = []) =>
        (await one<{ s: Record<string, number> }>("select public.campaign_audience_summary($1, $2, $3) as s", [audience, tagId, chosen])).s;
      expect(await summary("all")).toMatchObject({ group: 1550, getting: 1450, yes: 1450, saidNo: 50, notAsked: 50 });
      expect(await summary("tag", tag)).toMatchObject({ group: 1100, getting: 1100 });
      expect(await summary("loyal")).toMatchObject({ group: 1, getting: 1 });
      expect(await summary("chosen", null, ["c1150@example.com", "c1200@example.com", "C0003@Example.com "])).toMatchObject({ group: 3, getting: 2, saidNo: 1 });
      const all = await summary("all");
      expect((all as unknown as { preview: unknown[]; unasked: unknown[] }).preview).toHaveLength(12);
      expect((all as unknown as { unasked: unknown[] }).unasked).toHaveLength(50);

      await t.asOwner();
      const sending = await one<{ e: string[] }>("select public.campaign_audience_emails($1) as e", [campaign]);
      expect(sending.e).toHaveLength(1450);
    });

    it("counts and pages a campaign's sends; the backend may count, the team may not", async () => {
      await t.asUser(owner);
      expect(await one("select * from public.campaign_send_counts($1)", [campaign])).toEqual({ queued: 100, sending: 0, sent: 1300, failed: 50, skipped: 0, total: 1450 });
      const failed = await rows<{ status: string; total: number }>("select status, total from public.campaign_sends_page($1, 'failed', null, 10, 0)", [campaign]);
      expect(failed).toHaveLength(10);
      expect(failed[0]?.total).toBe(50);
      expect((await one<{ total: number }>("select total from public.campaign_sends_page($1, 'waiting', null, 1, 0)", [campaign])).total).toBe(100);
      expect((await one<{ total: number }>("select total from public.campaign_sends_page($1, null, 'c0012@', 5, 0)", [campaign])).total).toBe(1);
      await t.asOwner();
      expect((await one<{ total: number }>("select total from public.campaign_send_counts($1)", [campaign])).total).toBe(1450);
      await t.asUser(team);
      await expect(t.db.query("select * from public.campaign_send_counts($1)", [campaign])).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select * from public.campaign_sends_page($1)", [campaign])).rejects.toThrow(/not allowed/);
    });

    it("pages the subscribers with their totals", async () => {
      await t.asUser(owner);
      const page = await rows<{ total: number; said_yes: number; said_no: number }>("select * from public.subscribers_page(null, 'all', 25, 0)");
      expect(page).toHaveLength(25);
      expect(page[0]).toMatchObject({ total: 1500, said_yes: 1450, said_no: 50 });
      expect((await one<{ total: number }>("select total from public.subscribers_page('reader', 'yes', 1, 0)")).total).toBe(350);
      expect((await one<{ total: number }>("select total from public.subscribers_page(null, 'no', 1, 0)")).total).toBe(50);
    });
  });

  describe("offers and Loyal", () => {
    it("adds up each offer's uses for owners, and counts them for the backend's quote", async () => {
      await t.asUser(owner);
      const usage = await one<{ uses: number; discount_paise: number; paid_paise: number }>("select * from public.offer_usage() where offer_id = $1", [offer]);
      expect(usage.uses).toBeGreaterThan(0);
      expect(usage.discount_paise).toBe(usage.uses * 10000);
      expect(Number((await one<{ n: number }>("select public.loyal_count() as n")).n)).toBe(1);
      await t.asUser(team);
      await expect(t.db.query("select * from public.offer_usage()")).rejects.toThrow(/not allowed/);

      await t.asOwner();
      const counted = await one<{ total: number }>("select * from public.offer_use_counts(array[$1]::uuid[], 'c0001@example.com')", [offer]);
      expect(counted.total).toBe(usage.uses);
      expect((await one<{ l: boolean }>("select public.client_is_loyal(' C0001@example.com') as l")).l).toBe(true);
      expect((await one<{ l: boolean }>("select public.client_is_loyal('c0002@example.com') as l")).l).toBe(false);
      await t.asUser(owner);
      await expect(t.db.query("select public.client_is_loyal('c0001@example.com')")).rejects.toThrow(/permission denied/);
    });
  });

  it("keeps a tag's size for its list", async () => {
    await t.asUser(team);
    expect(await rows("select * from public.client_tag_sizes()")).toEqual([{ tag_id: tag, members: 1100 }]);
  });
});
