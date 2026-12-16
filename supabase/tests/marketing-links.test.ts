import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emailLinkId } from "../../src/lib/marketing/links";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261222090000_marketing_links.sql`: the Marketing page's saved links
 * (owners and the team; never deleted; fixed once they have visits), each
 * link's day rolled by the sweep, email campaigns as links, the last link
 * before a booking getting it, and money for owners only.
 */
describe("marketing links", () => {
  let t: TestDatabase;
  let owner: string;
  let helper: string;
  let client: string;

  type Overview = {
    owner: boolean;
    links: { id: string; name: string; visits: number; chats: number; looked: number; bookings: number; paise: number | null; spark: number[]; lastVisit: string | null; createdByName: string }[];
    emails: { id: string; link: string; visits: number; bookings: number }[];
  };

  /** A visit through a link, as the backend records it. */
  const visit = async (link: string | null, options: { visitor?: string; agoMinutes?: number; steps?: number; city?: string; events?: unknown[] } = {}) => {
    await t.asOwner();
    const visitor = options.visitor ?? crypto.randomUUID();
    const id = crypto.randomUUID();
    await t.db.query(
      `select public.record_visit_events(
         p_visit => $1, p_visitor => $2, p_ref => 'VL-0000', p_started => now() - make_interval(mins => $3), p_new => true,
         p_source => 'instagram', p_campaign => null, p_landing => '/en/', p_lang => 'en', p_device => 'mobile', p_city => $4, p_region => null,
         p_country => 'IN', p_views => 2, p_steps => $5, p_events => $6::jsonb, p_medium => 'social', p_content => null, p_link => $7)`,
      [id, visitor, options.agoMinutes ?? 5, options.city ?? "Pune", options.steps ?? 0, JSON.stringify(options.events ?? [[0, "view", "/en/"]]), link],
    );
    return { id, visitor };
  };

  /** A booking that went through, paid ₹2,199 directly, made by a website visitor. */
  const booking = async (visitor: string, agoMinutes = 1) => {
    const id = await t.createBooking(`${crypto.randomUUID()}@example.com`);
    await t.db.query("update public.bookings set status = 'confirmed', paid_by = 'outside', visitor_id = $2, created_at = now() - make_interval(mins => $3) where id = $1", [
      id,
      visitor,
      agoMinutes,
    ]);
    return id;
  };

  const overview = async (as: string, days: number | null = 30) => {
    await t.asUser(as);
    const { rows } = await t.db.query<{ out: Overview }>("select public.marketing_overview($1) as out", [days]);
    return rows[0]!.out;
  };

  const makeLink = async (as: string, fields: Record<string, string | null> = {}) => {
    await t.asUser(as);
    const values = { name: "Diwali story", place: "instagram-story", source: "instagram", medium: "social", content: "story", occasion: "Diwali 2026", campaign: "diwali-2026", ...fields };
    const { rows } = await t.db.query<{ id: string; created_by_name: string }>(
      "insert into public.marketing_links (name, place, source, medium, content, occasion, campaign) values ($1, $2, $3, $4, $5, $6, $7) returning id, created_by_name",
      [values.name, values.place, values.source, values.medium, values.content, values.occasion, values.campaign],
    );
    return rows[0]!;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    helper = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("lets owners and the team make links (named for who made them), and nobody else", async () => {
    const made = await makeLink(helper);
    expect(made.id).toMatch(/^[a-z2-9]{6}$/);
    expect(made.created_by_name).toBe("Helper");
    await t.asUser(client);
    expect((await t.db.query("select * from public.marketing_links")).rows).toHaveLength(0);
    await expect(makeLink(client)).rejects.toThrow(/row-level security/);
    await t.asAnon();
    await expect(t.db.query("select * from public.marketing_links")).rejects.toThrow(/permission denied/);
  });

  it("never deletes a link, and fixes where it points once it has visits (its name, occasion and archiving stay open)", async () => {
    const { id } = await makeLink(owner, { name: "Bio" });
    await t.asUser(owner);
    await t.db.query("update public.marketing_links set page = '/services/', lang = 'hi', offer_code = 'DIWALI' where id = $1", [id]);
    await expect(t.db.query("delete from public.marketing_links where id = $1", [id])).rejects.toThrow(/permission denied/);

    await visit(id);
    await t.asUser(owner);
    await expect(t.db.query("update public.marketing_links set page = '/kundli/' where id = $1", [id])).rejects.toThrow(/link_in_use/);
    await t.db.query("update public.marketing_links set name = 'Instagram bio', occasion = null, archived_at = now() where id = $1", [id]);
    const { rows } = await t.db.query("select name, page, lang, offer_code, archived_at is not null as archived from public.marketing_links where id = $1", [id]);
    expect(rows[0]).toEqual({ name: "Instagram bio", page: "/services/", lang: "hi", offer_code: "DIWALI", archived: true });
    await expect(t.db.query("update public.marketing_links set created_by_name = 'Someone' where id = $1", [id])).rejects.toThrow(/permission denied/);
  });

  it("adds up each link's days, gives a booking to the last link before it, and shows money to owners only", async () => {
    await t.asOwner();
    await t.db.exec("delete from public.site_visits; delete from public.marketing_link_days; delete from public.marketing_links;");
    const story = await makeLink(owner, { name: "Diwali story" });
    const status = await makeLink(owner, { name: "WhatsApp status", place: "whatsapp-status", source: "whatsapp", medium: "status", content: null, occasion: null, campaign: null });

    // Asha came through the story, then the status, then booked: the status gets it.
    const asha = await visit(story.id, { agoMinutes: 300, steps: 2, events: [[0, "view", "/en/"], [20, "view", "/en/services/career-consultation/"]] });
    await visit(status.id, { visitor: asha.visitor, agoMinutes: 100, steps: 512, events: [[0, "view", "/en/"], [9, "whatsapp", "/en/"]] });
    await booking(asha.visitor);
    // Ravi came through the story only, chatted and booked.
    const ravi = await visit(story.id, { agoMinutes: 50, steps: 512 | 2, city: "Mumbai", events: [[0, "view", "/en/services/career-consultation/"], [30, "whatsapp", "/en/services/career-consultation/"]] });
    await booking(ravi.visitor);
    // A visit through a link nobody saved is kept on the visit, but no link shows it.
    await visit("zzzzzz");

    await t.asOwner();
    await t.db.query("select public.tidy_insights()");
    const forOwner = await overview(owner);
    const storyCard = forOwner.links.find((link) => link.id === story.id)!;
    const statusCard = forOwner.links.find((link) => link.id === status.id)!;
    expect(storyCard).toMatchObject({ name: "Diwali story", visits: 2, looked: 2, chats: 1, bookings: 1, paise: 219900, createdByName: "Siddhesh" });
    expect(statusCard).toMatchObject({ visits: 1, chats: 1, bookings: 1, paise: 219900 });
    expect(storyCard.spark).toHaveLength(30);
    // The story's two visits were 300 and 50 minutes ago: both today in India time, or (before 5 am) one or both yesterday.
    const istDay = (ms: number) => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
    const today = istDay(Date.now());
    expect(storyCard.spark.at(-1)).toBe([300, 50].filter((minutes) => istDay(Date.now() - minutes * 60_000) === today).length);
    expect(storyCard.spark.slice(-2).reduce((sum, day) => sum + day, 0)).toBe(2);
    expect(forOwner.links).toHaveLength(2);

    const forTeam = await overview(helper);
    expect(forTeam.owner).toBe(false);
    expect(forTeam.links.find((link) => link.id === story.id)).toMatchObject({ visits: 2, bookings: 1, paise: null });

    await t.asUser(client);
    await expect(t.db.query("select public.marketing_overview(30)")).rejects.toThrow(/not allowed/);
  });

  it("tells a link's story: funnel, what they looked at, cities, devices, its bookings and the latest steps", async () => {
    await t.asUser(owner);
    const { rows: links } = await t.db.query<{ id: string }>("select id from public.marketing_links where name = 'Diwali story'");
    const { rows } = await t.db.query<{ out: Record<string, unknown> & { totals: Record<string, unknown>; feed: { what: string; city: string }[]; bookings: unknown[]; days: unknown[] } }>(
      "select public.marketing_link_story($1, 30) as out",
      [links[0]!.id],
    );
    const out = rows[0]!.out;
    expect(out.totals).toMatchObject({ visits: 2, looked: 2, chats: 1, bookings: 1, paise: 219900 });
    expect(out.services).toEqual({ "career-consultation": 2 });
    expect(out.cities).toEqual({ Pune: 1, Mumbai: 1 });
    expect(out.devices).toEqual({ mobile: 2 });
    expect(out.days).toHaveLength(30);
    expect(out.bookings).toHaveLength(1);
    expect(out.feed[0]).toMatchObject({ what: "whatsapp", city: "Mumbai" });
    expect(out.link).toMatchObject({ name: "Diwali story", hasVisits: true });

    await t.asUser(helper);
    const { rows: team } = await t.db.query<{ out: { totals: { paise: number | null }; bookings: { paise: number | null }[] } }>("select public.marketing_link_story($1, null) as out", [links[0]!.id]);
    expect(team[0]!.out.totals.paise).toBeNull();
    expect(team[0]!.out.bookings[0]!.paise).toBeNull();
  });

  it("counts an email campaign's visits under its own link, for owners only", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string; link: string }>(
      // Sent an hour before its visit (5 minutes ago), as it would be.
      "insert into public.email_campaigns (subject, body, status, started_at) values ('Diwali offers', 'Hi', 'sent', now() - interval '1 hour') returning id, public.email_link_id(id) as link",
    );
    const campaign = rows[0]!;
    expect(campaign.link).toBe(emailLinkId(campaign.id));
    await visit(campaign.link, { steps: 512 });
    await t.db.query("select public.tidy_insights()");

    expect((await overview(owner)).emails).toEqual([expect.objectContaining({ id: campaign.id, link: campaign.link, visits: 1 })]);
    expect((await overview(helper)).emails).toEqual([]);
    await t.asUser(helper);
    expect((await t.db.query<{ out: unknown }>("select public.marketing_link_story($1, null) as out", [campaign.link])).rows[0]!.out).toBeNull();
    await t.asUser(owner);
    const { rows: story } = await t.db.query<{ out: { kind: string; email: { subject: string }; totals: { visits: number; chats: number } } }>(
      "select public.marketing_link_story($1, null) as out",
      [campaign.link],
    );
    expect(story[0]!.out).toMatchObject({ kind: "email", email: { subject: "Diwali offers" }, totals: { visits: 1, chats: 1 } });
  });
});
