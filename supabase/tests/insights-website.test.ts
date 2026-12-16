import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JOURNEY_STEPS as S } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261227090000_insights_website.sql`: the Website tab. Each booking is put
 * under the channel, source, campaign and content of the visit it was made in
 * (the visit, else its journey, else its source word); bookings with none of
 * them aren't from the website. Visits are per visit while they're kept;
 * older periods have bookings and each channel's visits from the daily totals.
 */

let t: TestDatabase;
let helper: string;
let client: string;
let ids = 0;
const uuid = () => {
  ids += 1;
  return `00000000-0000-4000-8000-${ids.toString(16).padStart(12, "0")}`;
};

type Tags = { source?: string; medium?: string | null; campaign?: string | null; content?: string | null };

/** A website visit (as the backend writes it), an hour ago. */
const visit = async (tags: Tags & { steps?: number; person?: string }) => {
  await t.asOwner();
  const id = uuid();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, medium, campaign, content, landing, steps)
     values ($1, $1, 'VL-0000', (now() - interval '1 hour') at time zone 'Asia/Kolkata', now() - interval '1 hour', now() - interval '55 minutes',
             $2, $3, $4, $5, '/en/', $6)`,
    [id, tags.source ?? "direct", tags.medium ?? null, tags.campaign ?? null, tags.content ?? null, tags.steps ?? 0],
  );
  if (tags.person) await t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [id, tags.person]);
  return id;
};

let hour = 0;

/** A booking that went through; `created` an SQL expression (default a day ago). Paid online when `paid` is given. */
const booking = async (options: { email?: string; visit?: string; source?: string; journey?: object; madeBy?: string; paidBy?: string; amount?: number; paid?: number; created?: string }) => {
  await t.asOwner();
  hour += 1;
  const created = options.created ?? "now() - interval '1 day'";
  const { rows } = await t.db.query<{ id: string }>(
    `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, status, created_at, made_by, paid_by, source, visit_id, visitor_id)
     values ('career-consultation', now() + make_interval(days => 3, hours => ${hour}), now() + make_interval(days => 3, hours => ${hour}) + interval '30 minutes', 'Asha', $1, $2,
             'confirmed', ${created}, $3, $4, $5, $6, $6)
     returning id`,
    [options.email ?? "asha@example.com", options.amount ?? 150000, options.madeBy ?? null, options.paidBy ?? "online", options.source ?? null, options.visit ?? null],
  );
  const id = rows[0]!.id;
  if (options.journey) await t.db.query("insert into public.journeys (booking_id, journey) values ($1, $2::jsonb)", [id, JSON.stringify(options.journey)]);
  if (options.paid) {
    ids += 1;
    await t.db.query(`insert into public.payments (booking_id, provider, provider_order_id, amount_paise, status, method, captured_at) values ($1, 'phonepe', $2, $3, 'captured', 'upi', ${created})`, [
      id,
      `order_${ids}`,
      options.paid,
    ]);
  }
  return id;
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";
const OLDER = "now() - interval '200 days', now() - interval '100 days', now() - interval '300 days', now() - interval '200 days'";

type Row = { medium: string; source: string; campaign: string; content: string; visits: number | null; chats: number; bookings: number; paise: number | null };
type Sources = {
  owner: boolean;
  exact: boolean;
  totals: { visits: number; chats: number | null; bookings: number; paise: number | null; offSite: number; offSitePaise: number | null };
  rows: Row[];
  mediums: Record<string, number> | null;
  campaigns: { campaign: string; source: string | null; medium: string | null; visits: number; bookings: number; paise: number | null; firstDay: string | null; lastDay: string | null }[];
  series: { bucket: string; visitors: number }[];
  seriesBefore: { bucket: string; visitors: number }[];
  pages: Record<string, number>;
  devices: Record<string, number>;
  cities: Record<string, number>;
  signedIn: number | null;
};

const sources = async (user: string, period = PERIOD) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: Sources }>(`select public.insights_sources(${period}, 'day') as out`);
  return rows[0]!.out;
};

const rowOf = (out: Sources, key: Omit<Row, "visits" | "chats" | "bookings" | "paise">) =>
  out.rows.find((row) => row.medium === key.medium && row.source === key.source && row.campaign === key.campaign && row.content === key.content);

const originRows = async (user: string, args: string) => {
  await t.asUser(user);
  const { rows } = await t.db.query<{ out: { total: number; paise?: number | null; rows: { source: string }[] } }>(`select public.insights_origin_rows(${args}) as out`);
  return rows[0]!.out;
};

let owner: string;
let today: string;

beforeAll(async () => {
  t = await createTestDatabase();
  owner = await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  client = await t.createUser("asha@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  today = (await t.db.query<{ day: string }>("select public.ist_today()::text as day")).rows[0]!.day;

  // This period: four visits.
  await visit({ source: "google", medium: "search" });
  await visit({ source: "instagram", medium: "social", campaign: "diwali", content: "story", steps: S.whatsapp, person: client });
  const booked = await visit({ source: "instagram", medium: "social", campaign: "diwali", content: "bio", steps: S.book | S.paid | S.booked });
  await visit({});

  // Bookings: one made in a visit, one whose visit is only in its journey, one with only a source word,
  // one the team added (not from the website), and the team's own test (left out).
  await booking({ visit: booked, source: "instagram", paid: 150000 });
  await booking({ journey: { visit: { source: "email", medium: "email", campaign: "session-reminder", content: null } }, paid: 20000 });
  await booking({ source: "facebook" });
  await booking({ madeBy: owner, paidBy: "outside", amount: 50000 });
  await booking({ email: "helper@example.com", source: "google", paid: 100 });

  // The daily totals: today, and a day in the period before.
  await t.db.query(
    `insert into public.site_days (day, visitors, visits, campaigns, mediums, pages, devices, langs, cities)
     values (public.ist_today(), 4, 4, '{"diwali": 2}', '{"social": 2, "search": 1, "none": 1}', '{"/en/": 3, "/en/services/": 1}', '{"mobile": 4}', '{"en": 4}', '{"Pune": 2}'),
            (public.ist_today() - 40, 7, 7, '{}', '{}', '{}', '{}', '{}', '{}')`,
  );

  // An older period: a booking whose journey came from Google search, and that day's totals.
  await booking({ created: "now() - interval '150 days'", journey: { visit: { source: "google", medium: "search", campaign: null, content: null } } });
  await t.db.query(
    `insert into public.site_days (day, visitors, visits, mediums, campaigns)
     values (public.ist_today() - 150, 6, 7, '{"search": 5, "none": 2}', '{"navratri": 3}')`,
  );
});

afterAll(async () => {
  await t?.db.close();
});

describe("where visitors came from", () => {
  it("puts visits, chats and bookings under the channel, source, campaign and content", async () => {
    const out = await sources(owner);
    expect(out.exact).toBe(true);
    expect(rowOf(out, { medium: "social", source: "instagram", campaign: "diwali", content: "bio" })).toEqual({
      medium: "social", source: "instagram", campaign: "diwali", content: "bio", visits: 1, chats: 0, bookings: 1, paise: 150000,
    });
    expect(rowOf(out, { medium: "social", source: "instagram", campaign: "diwali", content: "story" })).toMatchObject({ visits: 1, chats: 1, bookings: 0 });
    expect(rowOf(out, { medium: "", source: "direct", campaign: "", content: "" })).toMatchObject({ visits: 1, bookings: 0 });
    // From the journey, and from the source word alone: no visits in the period.
    expect(rowOf(out, { medium: "email", source: "email", campaign: "session-reminder", content: "" })).toMatchObject({ visits: 0, bookings: 1, paise: 20000 });
    expect(rowOf(out, { medium: "unknown", source: "facebook", campaign: "", content: "" })).toMatchObject({ visits: 0, bookings: 1, paise: 0 });
    expect(out.rows).toHaveLength(6);
  });

  it("adds them up, with bookings not from the website and the team's tests apart", async () => {
    const out = await sources(owner);
    expect(out.totals).toEqual({ visits: 4, chats: 1, bookings: 3, paise: 170000, offSite: 1, offSitePaise: 50000 });
  });

  it("gives the team no money", async () => {
    const out = await sources(helper);
    expect(out.owner).toBe(false);
    expect(out.totals.paise).toBeNull();
    expect(out.totals.offSitePaise).toBeNull();
    expect(out.rows.every((row) => row.paise === null)).toBe(true);
    expect(out.campaigns.every((row) => row.paise === null)).toBe(true);
  });

  it("lists campaigns with where they came from and when they were seen", async () => {
    const out = await sources(owner);
    expect(out.campaigns).toEqual([
      { campaign: "diwali", source: "instagram", medium: "social", visits: 2, bookings: 1, paise: 150000, firstDay: today, lastDay: today },
      { campaign: "session-reminder", source: "email", medium: "email", visits: 0, bookings: 1, paise: 20000, firstDay: null, lastDay: null },
    ]);
  });

  it("gives visitors over time, the period before, pages, devices, cities and signed-in clients", async () => {
    const out = await sources(owner);
    expect(out.series).toEqual([{ bucket: today, visitors: 4 }]);
    expect(out.seriesBefore).toHaveLength(1);
    expect(out.seriesBefore[0]!.visitors).toBe(7);
    expect(out.pages).toEqual({ "/en/": 3, "/en/services/": 1 });
    expect(out.devices).toEqual({ mobile: 4 });
    expect(out.cities).toEqual({ Pune: 2 });
    expect(out.signedIn).toBe(1);
  });

  it("uses the daily totals and the bookings for older periods", async () => {
    const out = await sources(owner, OLDER);
    expect(out.exact).toBe(false);
    expect(out.rows).toEqual([{ medium: "search", source: "google", campaign: "", content: "", visits: null, chats: 0, bookings: 1, paise: 0 }]);
    expect(out.mediums).toEqual({ search: 5, none: 2 });
    expect(out.totals).toMatchObject({ visits: 7, chats: null, bookings: 1, offSite: 0 });
    expect(out.campaigns).toEqual([expect.objectContaining({ campaign: "navratri", visits: 3, bookings: 0 })]);
    expect(out.signedIn).toBeNull();
  });

  it("refuses clients", async () => {
    await t.asUser(client);
    await expect(t.db.query(`select public.insights_sources(${PERIOD}, 'day')`)).rejects.toThrow();
  });
});

describe("the rows behind a row", () => {
  const range = "now() - interval '30 days', now() + interval '1 minute'";

  it("lists the visits of a channel, source, campaign or content ('' for none)", async () => {
    expect((await originRows(helper, `'visits', ${range}, 'social', null, null, null`)).total).toBe(2);
    expect((await originRows(helper, `'visits', ${range}, null, 'instagram', 'diwali', 'bio'`)).total).toBe(1);
    expect((await originRows(helper, `'visits', ${range}, '', null, null, null`)).rows).toEqual([expect.objectContaining({ source: "direct" })]);
  });

  it("lists the bookings from the website, with what they brought in for owners", async () => {
    const instagram = await originRows(owner, `'bookings', ${range}, null, 'instagram', null, null`);
    expect(instagram.total).toBe(1);
    expect(instagram.paise).toBe(150000);
    expect((await originRows(owner, `'bookings', ${range}, null, null, null, null`)).total).toBe(3);
    expect((await originRows(helper, `'bookings', ${range}, 'email', null, null, null`)).paise).toBeNull();
    await t.asUser(helper);
    await expect(t.db.query(`select public.insights_origin_rows('people', ${range})`)).rejects.toThrow(/unknown list/);
  });
});
