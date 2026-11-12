import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261116090000_dashboard_list_pagination.sql`: server-side pagination,
 * search, counts, reorder, and role checks for reviews, offers, and email
 * campaigns.
 */
describe("dashboard list pagination", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;

  const rows = async <T>(sql: string, params: unknown[] = []) => (await t.db.query<T>(sql, params)).rows;
  const one = async <T>(sql: string, params: unknown[] = []) => (await rows<T>(sql, params))[0] as T;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("assistant@example.com");
    client = await t.createUser("visitor@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('assistant@example.com', false)");
  }, 120_000);

  afterAll(async () => {
    await t.db.close();
  });

  describe("reviews", () => {
    let r1 = "";
    let r2 = "";
    let r3 = "";
    let r4 = "";

    beforeAll(async () => {
      await t.asOwner();
      // Pending (2) + hidden (1)
      await t.db.query(`
        insert into public.reviews (name, text, lang, status, place, service_slug, email, created_at)
        values
          ('Asha P.', 'Very calm and clear reading that helped me decide.', 'en', 'pending', 'Pune', 'career-consultation', 'asha@example.com', now() - interval '2 hours'),
          ('Rohan 100%', 'Deep insight into my birth chart and timelines.', 'en', 'pending', 'Mumbai', 'match-making', 'rohan@example.com', now() - interval '1 hour'),
          ('Hidden User', 'Should only appear under the hidden review tab.', 'en', 'hidden', 'Nashik', 'prasna-analysis', null, now() - interval '3 hours')
      `);
      // Approved (4): r1 pos 0, r2 pos 1, r3/r4 null positions sorted newest approved first
      r1 = (
        await one<{ id: string }>(
          "insert into public.reviews (name, text, lang, status, position, approved_at, highlights) values ('First Review', 'Clear explanation and practical advice for life.', 'en', 'approved', 0, now() - interval '5 days', array['Clear explanation']) returning id",
        )
      ).id;
      r2 = (
        await one<{ id: string }>(
          "insert into public.reviews (name, text, lang, status, position, approved_at) values ('Second Review', 'Thoughtful session with detailed planetary guidance.', 'en', 'approved', 1, now() - interval '4 days') returning id",
        )
      ).id;
      r3 = (
        await one<{ id: string }>(
          "insert into public.reviews (name, text, lang, status, approved_at, social_network, social_handle, social_public) values ('Third Approved', 'Guided us gently through a tough transition.', 'en', 'approved', now() - interval '1 day', 'instagram', 'third_handle', true) returning id",
        )
      ).id;
      r4 = (
        await one<{ id: string }>(
          "insert into public.reviews (name, text, lang, status, approved_at) values ('Fourth Approved', 'Older unordered approved review sits after newer one.', 'en', 'approved', now() - interval '3 days') returning id",
        )
      ).id;
    });

    it("lets owner and team read counts and paginated slices, rejects non-admins", async () => {
      await t.asUser(client);
      await expect(t.db.query("select * from public.dashboard_reviews('approved', null, 10, 0)")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select * from public.dashboard_review_counts()")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select public.move_approved_review($1, 1)", [r1])).rejects.toThrow(/not allowed/);

      await t.asUser(team);
      expect(await one("select * from public.dashboard_review_counts()")).toEqual({ pending: 2, approved: 4, hidden: 1 });

      const page1 = await rows<{ id: string; highlights: string[]; total: number }>("select id, highlights, total from public.dashboard_reviews('approved', null, 2, 0)");
      const page2 = await rows<{ id: string; total: number }>("select id, total from public.dashboard_reviews('approved', null, 2, 2)");
      expect(page1.map((row) => row.id)).toEqual([r1, r2]);
      expect(page1[0]?.highlights).toEqual(["Clear explanation"]);
      expect(Number(page1[0]?.total)).toBe(4);
      expect(page2.map((row) => row.id)).toEqual([r3, r4]);
    });

    it("searches safely with literal % and _, and moves approved reviews across page boundaries", async () => {
      await t.asUser(owner);
      const literalPct = await rows<{ name: string }>("select name from public.dashboard_reviews('pending', '100%', 10, 0)");
      expect(literalPct.map((row) => row.name)).toEqual(["Rohan 100%"]);

      const byHandle = await rows<{ id: string }>("select id from public.dashboard_reviews('approved', 'third_handle', 10, 0)");
      expect(byHandle.map((row) => row.id)).toEqual([r3]);

      // Boundary checks
      expect((await one<{ moved: boolean }>("select public.move_approved_review($1, -1) as moved", [r1])).moved).toBe(false);
      expect((await one<{ moved: boolean }>("select public.move_approved_review($1, 1) as moved", [r4])).moved).toBe(false);

      // Move r3 (at index 2, page 2 when page size is 2) up across page boundary into index 1 (page 1)
      expect((await one<{ moved: boolean }>("select public.move_approved_review($1, -1) as moved", [r3])).moved).toBe(true);
      const afterMove = await rows<{ id: string; position: number }>("select id, position from public.dashboard_reviews('approved', null, 10, 0)");
      expect(afterMove.map((row) => row.id)).toEqual([r1, r3, r2, r4]);
      expect(afterMove.map((row) => row.position)).toEqual([0, 1, 2, 3]);
    });
  });

  describe("offers", () => {
    let liveOffer = "";
    let pausedOffer = "";
    let scheduledOffer = "";
    let usedUpOffer = "";
    let archivedOffer = "";

    beforeAll(async () => {
      await t.asOwner();
      liveOffer = (
        await one<{ id: string }>(
          "insert into public.offers (name, kind, code, discount_type, percent, starts_at) values ('Festival Code', 'code', 'FEST20', 'percent', 20, now() - interval '2 days') returning id",
        )
      ).id;
      pausedOffer = (
        await one<{ id: string }>(
          "insert into public.offers (name, kind, discount_type, flat_paise, paused, starts_at) values ('Paused Sale', 'sale', 'flat', 20000, true, now() - interval '1 day') returning id",
        )
      ).id;
      scheduledOffer = (
        await one<{ id: string }>(
          "insert into public.offers (name, kind, discount_type, percent, starts_at) values ('Upcoming Winter', 'sale', 'percent', 15, now() + interval '3 days') returning id",
        )
      ).id;
      usedUpOffer = (
        await one<{ id: string }>(
          "insert into public.offers (name, kind, code, discount_type, percent, max_uses, starts_at) values ('One Time', 'code', 'ONCE10', 'percent', 10, 1, now() - interval '1 day') returning id",
        )
      ).id;
      archivedOffer = (
        await one<{ id: string }>(
          "insert into public.offers (name, kind, discount_type, percent, starts_at, archived_at) values ('Old Sale', 'sale', 'percent', 5, now() - interval '10 days', now() - interval '1 day') returning id",
        )
      ).id;

      // Record one completed booking on liveOffer, one held (ignored), and one confirmed booking exhausting usedUpOffer
      await t.db.query(
        `insert into public.bookings (service_slug, starts_at, ends_at, status, contact_name, contact_email, offer_id, offer_label, offer_discount_paise, amount_paise)
         values
           ('match-making', now() + interval '1 day', now() + interval '1 day 30 minutes', 'completed', 'Buyer A', 'buyera@example.com', $1, 'Festival Code', 40000, 160000),
           ('match-making', now() + interval '2 days', now() + interval '2 days 30 minutes', 'held', 'Buyer Held', 'held@example.com', $1, 'Festival Code', 40000, 160000),
           ('match-making', now() + interval '3 days', now() + interval '3 days 30 minutes', 'confirmed', 'Buyer B', 'buyerb@example.com', $2, 'One Time', 10000, 90000)`,
        [liveOffer, usedUpOffer],
      );
    });

    it("enforces owner-only access and computes tab counts, search, pagination, and scoped usage", async () => {
      await t.asUser(team);
      await expect(t.db.query("select * from public.dashboard_offers('live', null, 10, 0)")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select * from public.dashboard_offer_counts()")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select * from public.offer_usage_for($1::uuid[])", [[liveOffer]])).rejects.toThrow(/not allowed/);

      await t.asUser(owner);
      expect(await one("select * from public.dashboard_offer_counts()")).toEqual({ live: 2, scheduled: 1, ended: 2 });

      const live1 = await rows<{ id: string; uses: number; discount_paise: number; paid_paise: number; total: number }>(
        "select id, uses, discount_paise, paid_paise, total from public.dashboard_offers('live', null, 1, 0)",
      );
      const live2 = await rows<{ id: string }>("select id from public.dashboard_offers('live', null, 1, 1)");
      expect([live1[0]?.id, live2[0]?.id].sort()).toEqual([liveOffer, pausedOffer].sort());
      expect(Number(live1[0]?.total)).toBe(2);

      const codeMatch = await rows<{ id: string; uses: number; discount_paise: number; paid_paise: number }>(
        "select id, uses, discount_paise, paid_paise from public.dashboard_offers('live', 'fest20', 10, 0)",
      );
      expect(codeMatch).toHaveLength(1);
      expect(codeMatch[0]?.id).toBe(liveOffer);
      expect(Number(codeMatch[0]?.uses)).toBe(1);
      expect(Number(codeMatch[0]?.discount_paise)).toBe(40000);
      expect(Number(codeMatch[0]?.paid_paise)).toBe(160000);

      const scheduled = await rows<{ id: string }>("select id from public.dashboard_offers('scheduled', null, 10, 0)");
      expect(scheduled.map((r) => r.id)).toEqual([scheduledOffer]);

      const ended = await rows<{ id: string }>("select id from public.dashboard_offers('ended', null, 10, 0)");
      expect(ended.map((r) => r.id).sort()).toEqual([archivedOffer, usedUpOffer].sort());

      const scoped = await rows<{ offer_id: string; uses: number }>("select offer_id, uses from public.offer_usage_for($1::uuid[])", [[liveOffer]]);
      expect(scoped).toHaveLength(1);
      expect(scoped[0]?.offer_id).toBe(liveOffer);
      expect(Number(scoped[0]?.uses)).toBe(1);
    });
  });

  describe("campaigns", () => {
    let draftId = "";
    let scheduledId = "";
    let sentId = "";
    let cancelledId = "";

    beforeAll(async () => {
      await t.asOwner();
      draftId = (
        await one<{ id: string }>(
          "insert into public.email_campaigns (kind, subject, body, status, created_at) values ('newsletter', 'Monthly Almanac', 'Hello', 'draft', now() - interval '4 hours') returning id",
        )
      ).id;
      scheduledId = (
        await one<{ id: string }>(
          "insert into public.email_campaigns (kind, subject, body, status, created_at) values ('greeting', 'Diwali Wishes', 'Warm wishes', 'scheduled', now() - interval '3 hours') returning id",
        )
      ).id;
      sentId = (
        await one<{ id: string }>(
          "insert into public.email_campaigns (kind, subject, body, status, recipients, sent, created_at) values ('offer', 'Spring Offer', '10% off', 'sent', 120, 118, now() - interval '2 hours') returning id",
        )
      ).id;
      cancelledId = (
        await one<{ id: string }>(
          "insert into public.email_campaigns (kind, subject, body, status, created_at) values ('update', 'Old Notice', 'Stopped', 'cancelled', now() - interval '1 hour') returning id",
        )
      ).id;
    });

    it("enforces owner-only access and supports newest-first pagination, status filter, search, and counts", async () => {
      await t.asUser(team);
      await expect(t.db.query("select * from public.dashboard_campaigns('all', null, 10, 0)")).rejects.toThrow(/not allowed/);
      await expect(t.db.query("select * from public.dashboard_campaign_counts()")).rejects.toThrow(/not allowed/);

      await t.asUser(owner);
      expect(await one("select * from public.dashboard_campaign_counts()")).toEqual({
        total: 4,
        draft: 1,
        scheduled: 1,
        sent: 1,
        cancelled: 1,
      });

      const page1 = await rows<{ id: string; total: number }>("select id, total from public.dashboard_campaigns('all', null, 2, 0)");
      const page2 = await rows<{ id: string; total: number }>("select id, total from public.dashboard_campaigns('all', null, 2, 2)");
      expect(page1.map((row) => row.id)).toEqual([cancelledId, sentId]);
      expect(Number(page1[0]?.total)).toBe(4);
      expect(page2.map((row) => row.id)).toEqual([scheduledId, draftId]);

      const onlySent = await rows<{ id: string }>("select id from public.dashboard_campaigns('sent', null, 10, 0)");
      expect(onlySent.map((row) => row.id)).toEqual([sentId]);

      const searched = await rows<{ id: string }>("select id from public.dashboard_campaigns('all', 'almanac', 10, 0)");
      expect(searched.map((row) => row.id)).toEqual([draftId]);
    });
  });
});

