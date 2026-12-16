import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261223090000_signed_in_visits.sql`: a visit made while a client is
 * signed in is linked to their account (taken from the session, never from
 * the browser), staff are never linked, the first account keeps a visit, at
 * most 30 a day; owners and the team read a client's visits by email; a
 * deleted account takes its links with it; links go after 90 days.
 */
describe("signed-in visits", () => {
  let t: TestDatabase;
  let owner: string;
  let helper: string;
  let asha: string;
  let ravi: string;

  type ClientVisit = {
    id: string;
    source: string;
    medium: string | null;
    link: string | null;
    linkName: string | null;
    city: string | null;
    views: number;
    steps: number;
    events: unknown[];
    booking: { id: string; reference: string } | null;
  };

  /** A visit, as the backend records it from the website's beacon. */
  const recordVisit = async (id: string, options: { link?: string | null; agoMinutes?: number } = {}) => {
    await t.asOwner();
    await t.db.query(
      `select public.record_visit_events(
         p_visit => $1, p_visitor => $2, p_ref => 'VL-0000', p_started => now() - make_interval(mins => $3), p_new => false,
         p_source => 'instagram', p_campaign => null, p_landing => '/en/', p_lang => 'en', p_device => 'mobile', p_city => 'Pune', p_region => null,
         p_country => 'IN', p_views => 2, p_steps => 6, p_events => $4::jsonb, p_medium => 'social', p_content => 'bio', p_link => $5)`,
      [id, crypto.randomUUID(), options.agoMinutes ?? 5, JSON.stringify([[0, "view", "/en/"], [40, "view", "/en/services/career/"]]), options.link ?? null],
    );
  };

  const link = async (as: string, visit: string) => {
    await t.asUser(as);
    const { rows } = await t.db.query<{ linked: boolean }>("select public.link_visit($1) as linked", [visit]);
    return rows[0]!.linked;
  };

  const linkedTo = async (visit: string) => {
    await t.asOwner();
    const { rows } = await t.db.query<{ person: string }>("select person from public.visit_people where visit = $1", [visit]);
    return rows[0]?.person ?? null;
  };

  const visitsOf = async (as: string, email: string) => {
    await t.asUser(as);
    const { rows } = await t.db.query<{ out: ClientVisit[] }>("select public.client_visits($1) as out", [email]);
    return rows[0]!.out;
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    helper = await t.createUser("helper@example.com");
    asha = await t.createUser("asha@example.com");
    ravi = await t.createUser("ravi@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("links a signed-in client's visit to their account, once, and the first account keeps it", async () => {
    const visit = crypto.randomUUID();
    expect(await link(asha, visit)).toBe(true);
    expect(await link(asha, visit)).toBe(true);
    expect(await linkedTo(visit)).toBe(asha);

    expect(await link(ravi, visit)).toBe(false);
    expect(await linkedTo(visit)).toBe(asha);
  });

  it("never links staff, and refuses visitors who aren't signed in", async () => {
    const visit = crypto.randomUUID();
    expect(await link(owner, visit)).toBe(false);
    expect(await link(helper, visit)).toBe(false);
    expect(await linkedTo(visit)).toBeNull();

    await t.asAnon();
    await expect(t.db.query("select public.link_visit($1)", [visit])).rejects.toThrow(/permission denied/);
  });

  it("keeps the table itself closed to the website", async () => {
    await t.asUser(asha);
    await expect(t.db.query("select * from public.visit_people")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [crypto.randomUUID(), asha])).rejects.toThrow(/permission denied/);
  });

  it("links at most 30 visits an account a day", async () => {
    const spammer = await t.createUser("spam@example.com");
    for (let i = 0; i < 30; i += 1) expect(await link(spammer, crypto.randomUUID())).toBe(true);
    expect(await link(spammer, crypto.randomUUID())).toBe(false);
  });

  it("shows owners and the team a client's visits by email, newest first, with the link and the booking it led to", async () => {
    await t.asUser(owner);
    await t.db.query("insert into public.marketing_links (name, place, source, medium, content) values ('Instagram bio', 'instagram-bio', 'instagram', 'social', 'bio')");
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("select id from public.marketing_links where name = 'Instagram bio'");
    const linkId = rows[0]!.id;

    const older = crypto.randomUUID();
    const newer = crypto.randomUUID();
    // Linked before its first beacon arrived: still shows once it does.
    expect(await link(asha, newer)).toBe(true);
    await recordVisit(older, { agoMinutes: 120 });
    await recordVisit(newer, { link: linkId, agoMinutes: 10 });
    expect(await link(asha, older)).toBe(true);
    // Someone else's visit, and an anonymous one, stay out of Asha's list.
    const anonymous = crypto.randomUUID();
    await recordVisit(anonymous);

    const booking = await t.createBooking("asha@example.com", asha);
    await t.asOwner();
    await t.db.query("update public.bookings set visit_id = $2 where id = $1", [booking, newer]);

    for (const as of [owner, helper]) {
      const visits = await visitsOf(as, "  Asha@Example.com ");
      const ids = visits.map((visit) => visit.id);
      expect(ids.indexOf(newer)).toBeLessThan(ids.indexOf(older));
      expect(ids).not.toContain(anonymous);
      const first = visits.find((visit) => visit.id === newer)!;
      expect(first).toMatchObject({ source: "instagram", medium: "social", link: linkId, linkName: "Instagram bio", city: "Pune", views: 2 });
      expect(first.booking?.id).toBe(booking);
      expect(first.events).toHaveLength(2);
      expect(visits.find((visit) => visit.id === older)!.booking).toBeNull();
    }

    expect(await visitsOf(owner, "nobody@example.com")).toEqual([]);
  });

  it("refuses clients reading visits, their own included", async () => {
    await t.asUser(asha);
    await expect(t.db.query("select public.client_visits('asha@example.com')")).rejects.toThrow(/not allowed/);
  });

  it("forgets the links of a deleted account, leaving its visits anonymous", async () => {
    const leaving = await t.createUser("leaving@example.com");
    const visit = crypto.randomUUID();
    await recordVisit(visit);
    expect(await link(leaving, visit)).toBe(true);

    await t.asOwner();
    await t.db.query("delete from auth.users where id = $1", [leaving]);
    expect(await linkedTo(visit)).toBeNull();
    const { rows } = await t.db.query<{ count: number }>("select count(*)::int as count from public.site_visits where id = $1", [visit]);
    expect(rows[0]!.count).toBe(1);
  });

  it("deletes links older than 90 days in the sweep's tidy-up", async () => {
    const old = crypto.randomUUID();
    const recent = crypto.randomUUID();
    await t.asOwner();
    await t.db.query("insert into public.visit_people (visit, person, day) values ($1, $3, public.ist_today() - 91), ($2, $3, public.ist_today() - 90)", [old, recent, ravi]);
    await t.db.query("select public.tidy_insights()");
    expect(await linkedTo(old)).toBeNull();
    expect(await linkedTo(recent)).toBe(ravi);
  });
});
