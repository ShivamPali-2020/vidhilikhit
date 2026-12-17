import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `docs/dashboard/insights-queries.sql`, the queries Siddhesh pastes into the
 * SQL Editor: every one runs on the migrated database, with some visits and
 * bookings in it, inside a read-only transaction (so none of them writes);
 * Part A only reads bookings, so it works on production before the Insights
 * release.
 */
const FILE = join(import.meta.dirname, "..", "..", "docs", "dashboard", "insights-queries.sql");
const sql = readFileSync(FILE, "utf8");

describe("the SQL Editor's insights queries", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
    const client = await t.createUser("asha@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true)");
    const owner = await t.createUser("siddhesh@example.com");
    await t.asUser(owner);
    await t.db.query("insert into public.marketing_links (name, place, source, medium, content) values ('Instagram bio', 'instagram-bio', 'instagram', 'social', 'bio')");
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("select id from public.marketing_links limit 1");
    const visitor = crypto.randomUUID();
    const visit = crypto.randomUUID();
    await t.db.query(
      `select public.record_visit_events(
         p_visit => $1, p_visitor => $2, p_ref => 'VL-7K2QM8', p_started => now() - interval '3 minutes', p_new => true,
         p_source => 'instagram', p_campaign => 'diwali-2026', p_landing => '/en/', p_lang => 'en', p_device => 'mobile', p_city => 'Pune', p_region => null,
         p_country => 'IN', p_views => 3, p_steps => 518, p_events => $3::jsonb, p_medium => 'social', p_content => 'bio', p_link => $4)`,
      [visit, visitor, JSON.stringify([[0, "view", "/en/"], [20, "view", "/en/services/career/"], [60, "view", "/en/book/career/"], [90, "whatsapp", "/en/book/career/"]]), rows[0]!.id],
    );
    const booking = await t.createBooking("asha@example.com", client);
    await t.db.query("update public.bookings set status = 'confirmed', visitor_id = $2, visit_id = $3 where id = $1", [booking, visitor, visit]);
    await t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [visit, client]);
    await t.db.query("select public.tidy_insights()");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("runs every query, and none of them writes", async () => {
    await t.asOwner();
    await t.db.exec("begin read only;");
    try {
      const results = await t.db.exec(sql);
      expect(results.length).toBeGreaterThanOrEqual(24);
      // The visit above shows where it should: on the site now, and its WhatsApp code finds it.
      const rowsOf = (heading: string) => {
        const index = sql.split(/^-- (?=[ABC]\d+\.)/m).findIndex((part) => part.startsWith(heading)) - 1;
        return results[index]?.rows ?? [];
      };
      expect(rowsOf("B2.")).toHaveLength(1);
      expect(rowsOf("B16.")).toHaveLength(1);
      expect(rowsOf("B10.")).toEqual([{ consultation: "career", visits_that_looked: 1, visits_that_opened_booking_page: 1 }]);
    } finally {
      await t.db.exec("rollback;");
    }
  });

  it("reads only bookings in Part A, which works before the Insights release", () => {
    const partA = sql.slice(sql.indexOf("-- PART A"), sql.indexOf("-- PART B"));
    expect(partA).toContain("public.bookings");
    expect(partA).not.toMatch(/site_visits|site_days|money_ledger|ist_today|visit_people|payment_failures/);
  });
});
