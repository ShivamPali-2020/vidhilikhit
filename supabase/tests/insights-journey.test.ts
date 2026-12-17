import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PATH_STEPS } from "../../src/lib/insights/journey-path";
import { JOURNEY_STEPS as S } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261226090000_insights_journey.sql`: the Journey tab. The path counts each
 * visit at every step it reached or went past, the Flow puts each visit once
 * by source and how far it got, filters narrow both, older periods fall back
 * to the daily totals, and the visits behind a step open as a list.
 */

let t: TestDatabase;
let helper: string;
let client: string;
let ids = 0;
const uuid = () => {
  ids += 1;
  return `00000000-0000-4000-8000-${ids.toString(16).padStart(12, "0")}`;
};

/** A website visit (as the backend writes it), `ago` in minutes. */
const visit = async (options: { steps?: number; source?: string; device?: string; ago?: number }) => {
  await t.asOwner();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, device, landing, steps)
     values ($1, $1, 'VL-0000', (now() - make_interval(mins => $2)) at time zone 'Asia/Kolkata', now() - make_interval(mins => $2), now() - make_interval(mins => $2) + interval '5 minutes',
             $3, $4, '/en/', $5)`,
    [uuid(), options.ago ?? 60, options.source ?? "google", options.device ?? "mobile", options.steps ?? 0],
  );
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute', now() - interval '60 days', now() - interval '30 days'";

type Journey = {
  exact: boolean;
  path: { step: string; visits: number }[];
  before: { step: string; visits: number }[] | null;
  side: { whatsapp: number; call: number; tool: number; toolBooked: number | null; toolUsed: number; toolPdf: number; plan: number };
  sources: { key: string; visits: number }[];
  devices: Record<string, number> | null;
  flow: { source: string; outcome: string; visits: number }[];
  interested: number;
};

const journey = async (args = `${PERIOD}, null, null`) => {
  await t.asUser(helper);
  const { rows } = await t.db.query<{ out: Journey }>(`select public.insights_journey(${args}) as out`);
  return rows[0]!.out;
};

const counts = (path: Journey["path"]) => path.map((row) => row.visits);

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  client = await t.createUser("asha@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // This period: 6 visits from google and instagram, phones and a computer.
  await visit({ steps: 0 });
  await visit({ steps: S.consultations });
  await visit({ steps: S.consultation | S.book | S.time, source: "instagram" });
  await visit({ steps: S.book | S.time | S.details | S.contact | S.pay | S.failed | S.whatsapp, source: "instagram" });
  await visit({ steps: S.book | S.time | S.details | S.pay | S.paid | S.booked | S.tool, device: "desktop" });
  await visit({ steps: S.tool | S.call });
  // Six more sources with one visit each: the Flow keeps the top six.
  for (const source of ["bing", "facebook", "youtube", "x", "yahoo"]) await visit({ source });
  // The period before: 2 visits, one booked.
  await visit({ ago: 45 * 24 * 60, steps: S.consultations });
  await visit({ ago: 45 * 24 * 60, steps: S.book | S.booked });
});

afterAll(async () => {
  await t?.db.close();
});

describe("the path", () => {
  it("is the same steps and bits as the app's", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ step: string; mask: number }>("select step, mask from public.journey_path() order by at");
    expect(rows.map((row) => [row.step, row.mask])).toEqual(PATH_STEPS.map((row) => [row.step, row.mask]));
  });

  it("counts each visit at every step it reached or went past", async () => {
    const out = await journey();
    expect(out.exact).toBe(true);
    // visits, looked, consultation, book, time, details, pay, booked
    expect(counts(out.path)).toEqual([11, 4, 3, 3, 3, 2, 2, 1]);
    expect(counts(out.before!)).toEqual([2, 2, 1, 1, 1, 1, 1, 1]);
    expect(out.side).toEqual({ whatsapp: 1, call: 1, tool: 2, toolBooked: 1, toolUsed: 0, toolPdf: 0, plan: 0 });
  });

  it("is narrowed by a source and a device, and so is the period before", async () => {
    expect(counts((await journey(`${PERIOD}, 'Instagram', null`)).path)).toEqual([2, 2, 2, 2, 2, 1, 1, 0]);
    const computers = await journey(`${PERIOD}, null, 'desktop'`);
    expect(counts(computers.path)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(computers.before![0]!.visits).toBe(0);
    await t.asUser(helper);
    await expect(t.db.query(`select public.insights_journey(${PERIOD}, null, 'watch')`)).rejects.toThrow(/bad device/);
  });

  it("gives the sources and devices to choose from", async () => {
    const out = await journey();
    expect(out.sources.slice(0, 2)).toEqual([
      { key: "google", visits: 4 },
      { key: "instagram", visits: 2 },
    ]);
    expect(out.sources).toHaveLength(7);
    expect(out.devices).toEqual({ mobile: 10, tablet: 0, desktop: 1 });
    // Devices follow the source chosen.
    expect((await journey(`${PERIOD}, 'instagram', null`)).devices).toEqual({ mobile: 2, tablet: 0, desktop: 0 });
  });
});

describe("the Flow", () => {
  it("puts each visit once, by source (top six, the rest as other) and how far it got", async () => {
    const out = await journey();
    const flow = Object.fromEntries(out.flow.map((row) => [`${row.source}>${row.outcome}`, row.visits]));
    expect(flow).toMatchObject({ "google>looked": 2, "google>booked": 1, "google>chat": 1, "instagram>book": 1, "instagram>chat": 1 });
    expect(out.flow.reduce((sum, row) => sum + row.visits, 0)).toBe(11);
    // google, instagram and the first four of the one-visit sources (by name) stay; the fifth is other.
    expect(new Set(out.flow.map((row) => row.source))).toEqual(new Set(["google", "instagram", "bing", "facebook", "x", "yahoo", "other"]));
  });
});

describe("older periods", () => {
  it("use the daily totals, without filters or Flow", async () => {
    await t.asOwner();
    await t.db.query(
      `insert into public.site_days (day, visitors, visits, steps) values (public.ist_today() - 200, 40, 45, '{"looked": 12, "consultation": 9, "book": 6, "time": 3, "details": 2, "pay": 2, "booked": 1, "whatsapp": 5}')`,
    );
    const out = await journey("now() - interval '210 days', now() - interval '190 days', now() - interval '230 days', now() - interval '210 days', null, null");
    expect(out.exact).toBe(false);
    expect(counts(out.path)).toEqual([40, 12, 9, 6, 3, 2, 2, 1]);
    expect(out).toMatchObject({ before: null, sources: [], devices: null, flow: [], side: { whatsapp: 5, toolBooked: null } });
  });

  it("are for the team and owners only", async () => {
    await t.asUser(client);
    await expect(t.db.query(`select public.insights_journey(${PERIOD}, null, null)`)).rejects.toThrow(/not allowed/);
  });
});

describe("the visits behind the path", () => {
  const rows = async (args: string) => {
    await t.asUser(helper);
    const { rows: out } = await t.db.query<{ out: { total: number; visitors: number; rows: { source: string; steps: number }[] } }>(
      `select public.insights_visit_rows(now() - interval '30 days', now() + interval '1 minute', ${args}) as out`,
    );
    return out[0]!.out;
  };

  it("opens the visits that reached a step or went further", async () => {
    expect((await rows("'time', null, null, null")).total).toBe(3);
    expect((await rows("'booked', null, null, null")).total).toBe(1);
    expect((await rows("'visits', null, null, null")).total).toBe(11);
    expect((await rows("'whatsapp', null, null, null")).total).toBe(1);
  });

  it("opens a band of the Flow, Other included", async () => {
    expect((await rows("null, 'chat', 'google', null")).total).toBe(1);
    const other = await rows("null, null, 'other', null");
    expect(other.total).toBe(1);
    expect(other.rows[0]!.source).toBe("youtube");
    expect((await rows("null, null, null, 'desktop'")).total).toBe(1);
  });

  it("refuses what it doesn't know", async () => {
    await t.asUser(helper);
    await expect(t.db.query("select public.insights_visit_rows(now() - interval '1 day', now(), 'nowhere')")).rejects.toThrow(/unknown step/);
    await expect(t.db.query("select public.insights_visit_rows(now() - interval '1 day', now(), null, 'gone')")).rejects.toThrow(/unknown outcome/);
  });
});
