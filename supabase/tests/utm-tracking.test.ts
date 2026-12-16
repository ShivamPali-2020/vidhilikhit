import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261221090000_utm_tracking.sql`: a visit keeps its link's medium, content
 * and saved link; the daily summary counts campaigns and mediums; a
 * booking's journey keeps them, with every link seen before it.
 */
describe("utm tracking", () => {
  let t: TestDatabase;

  type Tags = { source?: string; campaign?: string | null; medium?: string | null; content?: string | null; link?: string | null; agoMinutes?: number };
  /** A visit as the backend records it (`record_visit_events`), with the link's tags when given. */
  const visit = async (visitor: string, tags: Tags = {}, id: string = crypto.randomUUID()) => {
    const { rows } = await t.db.query<{ kept: boolean }>(
      `select public.record_visit_events(
         p_visit => $1, p_visitor => $2, p_ref => 'VL-0000', p_started => now() - make_interval(mins => $3), p_new => false,
         p_source => $4, p_campaign => $5, p_landing => '/en/', p_lang => 'en', p_device => 'mobile', p_city => 'Pune', p_region => null,
         p_country => 'IN', p_views => 1, p_steps => 0, p_events => '[[0, "view", "/en/"]]'::jsonb,
         p_medium => $6, p_content => $7, p_link => $8) as kept`,
      [id, visitor, tags.agoMinutes ?? 5, tags.source ?? "direct", tags.campaign ?? null, tags.medium ?? null, tags.content ?? null, tags.link ?? null],
    );
    return { id, kept: rows[0]!.kept };
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    await t.asOwner();
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("keeps a visit's medium, content and saved link from its first beacon", async () => {
    const visitor = crypto.randomUUID();
    const first = await visit(visitor, { source: "instagram", campaign: "diwali-2026", medium: "social", content: "story", link: "k7m2qd" });
    expect(first.kept).toBe(true);
    await visit(visitor, { source: "google", medium: "search", content: "other", link: "zzzzzz" }, first.id);
    const { rows } = await t.db.query("select source, campaign, medium, content, link from public.site_visits where id = $1", [first.id]);
    expect(rows[0]).toEqual({ source: "instagram", campaign: "diwali-2026", medium: "social", content: "story", link: "k7m2qd" });
  });

  it("still takes a beacon from a backend that sends no tags, and refuses a word that isn't clean", async () => {
    const visitor = crypto.randomUUID();
    const id = crypto.randomUUID();
    const { rows } = await t.db.query<{ kept: boolean }>(
      `select public.record_visit_events($1, $2, 'VL-0000', now(), false, 'google', null, '/en/', 'en', 'mobile', null, null, null, 1, 0, '[]'::jsonb) as kept`,
      [id, visitor],
    );
    expect(rows[0]?.kept).toBe(true);
    const { rows: saved } = await t.db.query("select medium, content, link from public.site_visits where id = $1", [id]);
    expect(saved[0]).toEqual({ medium: null, content: null, link: null });
    await expect(visit(visitor, { link: "Not Clean!" })).rejects.toThrow(/link_check/);
    await expect(visit(visitor, { medium: "x".repeat(61) })).rejects.toThrow(/medium_check/);
  });

  it("counts each day's campaigns and mediums in its summary", async () => {
    await t.db.query("delete from public.site_visits");
    await visit(crypto.randomUUID(), { source: "instagram", campaign: "diwali-2026", medium: "social" });
    await visit(crypto.randomUUID(), { source: "facebook", campaign: "diwali-2026", medium: "social" });
    await visit(crypto.randomUUID(), { source: "email", campaign: "navratri", medium: "email" });
    await visit(crypto.randomUUID());
    await t.db.query("select public.tidy_insights()");
    // The India date of the visits (5 minutes ago): yesterday just after midnight, not today.
    const { rows } = await t.db.query<{ campaigns: Record<string, number>; mediums: Record<string, number> }>(
      "select campaigns, mediums from public.site_days where day = ((now() - interval '5 minutes') at time zone 'Asia/Kolkata')::date",
    );
    expect(rows[0]?.campaigns).toEqual({ "diwali-2026": 2, navratri: 1 });
    expect(rows[0]?.mediums).toEqual({ social: 2, email: 1, none: 1 });
  });

  it("keeps the links behind a booking in its journey, the latest last", async () => {
    const visitor = crypto.randomUUID();
    await visit(visitor, { source: "instagram", medium: "social", content: "bio", link: "bio111", agoMinutes: 300 });
    await visit(visitor, { source: "whatsapp", medium: "status", link: "sts222", agoMinutes: 200 });
    await visit(visitor, { source: "instagram", medium: "social", content: "bio", link: "bio111", agoMinutes: 100 });
    const booked = await visit(visitor, { source: "google", medium: "search", agoMinutes: 10 });
    // A link seen after the booking doesn't count.
    await visit(visitor, { source: "youtube", link: "yt3333", agoMinutes: 1 });
    const { rows } = await t.db.query<{ journey: Record<string, unknown> }>("select public.journey_of($1, $2, now() - interval '5 minutes') as journey", [visitor, booked.id]);
    const journey = rows[0]!.journey;
    expect(journey.first).toEqual({ source: "instagram", medium: "social", campaign: null, content: "bio", link: "bio111", landing: "/en/" });
    expect(journey.visit).toMatchObject({ source: "google", medium: "search", content: null, link: null });
    expect(journey.links).toEqual(["sts222", "bio111"]);
  });
});
