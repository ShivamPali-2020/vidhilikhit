import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JOURNEY_STEPS as S, pageSteps, rashiOfPath, toolOfPath } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270102090000_insights_tools_people.sql` (Insights Step 3.2): each free
 * tool's funnel and Rashifal's signs, the daily totals for older periods, the
 * follow-up list of signed-in tool users, a leave beacon moving a visit's end,
 * one person's journey and the latest people.
 */

let t: TestDatabase;
let helper: string;
let asha: string;
let ravi: string;
let ids = 0;
const uuid = () => {
  ids += 1;
  return `00000000-0000-4000-8000-${ids.toString(16).padStart(12, "0")}`;
};

type Event = [number, string, string?];

/** The step bits the backend works out from a visit's events (`checkBeacon`). */
const stepsOf = (events: Event[]) =>
  events.reduce((bits, [, name, detail]) => bits | (name === "view" ? pageSteps(detail ?? "") : name in S ? S[name as keyof typeof S] : 0), 0);

/** A website visit as the backend keeps it; `ago` in minutes. Returns its ID. */
const visit = async (options: { visitor: string; events: Event[]; steps?: number; ago?: number; source?: string; person?: string; length?: number }) => {
  const id = uuid();
  const ago = options.ago ?? 60;
  await t.asOwner();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, device, landing, views, steps, events)
     values ($1, $2, 'VL-0000', (now() - make_interval(mins => $3)) at time zone 'Asia/Kolkata', now() - make_interval(mins => $3),
             now() - make_interval(mins => $3) + make_interval(secs => $8), $4, 'mobile', $5, $6, $7, $9)`,
    [id, options.visitor, ago, options.source ?? "google", options.events.find((e) => e[1] === "view")?.[2] ?? "/en/", options.events.filter((e) => e[1] === "view").length, (options.steps ?? 0) | stepsOf(options.events), options.length ?? 120, JSON.stringify(options.events)],
  );
  if (options.person) await t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [id, options.person]);
  return id;
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute'";
const BEFORE = "now() - interval '60 days', now() - interval '30 days'";

type Tool = { key: string; opened: number; used: number; pdf: number; asked: number; booked: number | null; card?: Record<string, number | null> };
type Tools = {
  exact: boolean;
  tools: Tool[];
  rashis: { key: string; visitors: number }[];
  before: Tool[] | null;
  follow: { total: number; rows: { id: string; name: string | null; email: string; tool: string; did: string; detail: string | null }[] };
};

const tools = async (args = `${PERIOD}, ${BEFORE}`) => {
  await t.asUser(helper);
  const { rows } = await t.db.query<{ out: Tools }>(`select public.insights_tools(${args}) as out`);
  return rows[0]!.out;
};
const toolOf = (out: Tools, key: string) => out.tools.find((row) => row.key === key)!;

// Browsers.
const A = "10000000-0000-4000-8000-00000000000a";
const B = "10000000-0000-4000-8000-00000000000b";
const C = "10000000-0000-4000-8000-00000000000c";
const D = "10000000-0000-4000-8000-00000000000d";
const E = "10000000-0000-4000-8000-00000000000e";

let ashaVisit: string;

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  asha = await t.createUser("asha@example.com");
  ravi = await t.createUser("ravi@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  await t.db.query("update public.profiles set full_name = 'Asha Patil', phone = '+919876543210' where id = $1", [asha]);
  await t.db.query("update public.profiles set full_name = 'Ravi Kumar' where id = $1", [ravi]);

  // A: opened Kundli, got a result and the PDF; came back the next day and booked.
  await visit({ visitor: A, ago: 3 * 24 * 60, events: [[0, "view", "/en/kundli/"], [40, "tool_used", "kundli"], [70, "pdf", "kundli"]] });
  await visit({ visitor: A, ago: 2 * 24 * 60, steps: 4 | 65536, events: [[0, "view", "/en/book/career-consultation/"], [90, "booked", "career-consultation"]] });
  // B: opened Kundli only, then Milan with a result.
  await visit({ visitor: B, ago: 120, events: [[0, "view", "/hi/kundli/"], [30, "view", "/hi/kundli-matching/"], [60, "tool_used", "milan"]] });
  // C: Asha, signed in: Rashifal home, then Mesh weekly and today.
  ashaVisit = await visit({
    visitor: C,
    ago: 90,
    person: asha,
    events: [[0, "view", "/en/horoscope/"], [20, "view", "/en/horoscope/weekly/mesh/"], [50, "view", "/en/horoscope/today/mesh/"]],
  });
  // C again, signed out, earlier: Panchang only opened.
  await visit({ visitor: C, ago: 5 * 24 * 60, events: [[0, "view", "/en/panchang/"]] });
  // D: Ravi, signed in: a Manglik result and PDF, then he booked.
  await visit({ visitor: D, ago: 200, person: ravi, events: [[0, "view", "/mr/manglik-dosha/"], [20, "tool_used", "manglik"], [40, "pdf", "manglik"]] });
  const booking = await t.createBooking("ravi@example.com", ravi);
  await t.asOwner();
  await t.db.query("update public.bookings set status = 'confirmed', created_at = now() - interval '100 minutes' where id = $1", [booking]);
  // E: reads Rashifal: Vrishabh weekly. In the period before: a Kundli result.
  await visit({ visitor: E, ago: 30, source: "instagram", events: [[0, "view", "/en/horoscope/weekly/vrishabh/"]] });
  await visit({ visitor: E, ago: 40 * 24 * 60, events: [[0, "view", "/en/kundli/"], [10, "tool_used", "kundli"]] });
});

afterAll(async () => {
  await t?.db.close();
});

describe("the tools' pages", () => {
  it("are read the same in SQL as in the website's code", async () => {
    const paths = ["/en/kundli/", "/hi/kundli-matching/", "/mr/manglik-dosha/", "/en/panchang/", "/en/horoscope/", "/en/horoscope/weekly/mesh/", "/en/horoscope/yearly/mesh/", "/en/services/", "/en/kundli-report/"];
    await t.asOwner();
    for (const path of paths) {
      const { rows } = await t.db.query<{ tool: string | null; rashi: string | null }>("select public.tool_of_path($1) as tool, public.rashi_of_path($1) as rashi", [path]);
      expect(rows[0], path).toEqual({ tool: toolOfPath(path), rashi: rashiOfPath(path) });
    }
  });
});

describe("the Free tools card", () => {
  it("counts each tool's visitors who opened it, got a result, took the PDF and booked", async () => {
    const out = await tools();
    expect(out.exact).toBe(true);
    expect(out.tools.map((row) => row.key)).toEqual(["kundli", "milan", "manglik", "panchang", "rashifal"]);
    // A booked the next day; B didn't.
    expect(toolOf(out, "kundli")).toEqual({ key: "kundli", opened: 2, used: 1, pdf: 1, asked: 0, booked: 1, card: { seen: 0, asked: 0, book: 0, booked: 0 } });
    expect(toolOf(out, "milan")).toEqual({ key: "milan", opened: 1, used: 1, pdf: 0, asked: 0, booked: 0, card: { seen: 0, asked: 0, book: 0, booked: 0 } });
    expect(toolOf(out, "manglik")).toMatchObject({ opened: 1, used: 1, pdf: 1 });
    expect(toolOf(out, "panchang")).toMatchObject({ opened: 1, used: 0, pdf: 0 });
    // Rashifal: opened by Asha and E; "used" is a sign read.
    expect(toolOf(out, "rashifal")).toMatchObject({ opened: 2, used: 2, pdf: 0 });
    expect(out.rashis).toEqual([
      { key: "today|mesh", visitors: 1 },
      { key: "weekly|mesh", visitors: 1 },
      { key: "weekly|vrishabh", visitors: 1 },
    ]);
    // The period before: E's Kundli result.
    expect(out.before!.find((row) => row.key === "kundli")).toMatchObject({ opened: 1, used: 1 });
  });

  it("lists signed-in clients who used a tool and haven't booked since", async () => {
    const out = await tools();
    // Ravi booked after his Manglik PDF; Asha didn't after reading Mesh.
    expect(out.follow.total).toBe(1);
    expect(out.follow.rows).toEqual([expect.objectContaining({ id: asha, name: "Asha Patil", email: "asha@example.com", tool: "rashifal", did: "used", detail: "today|mesh" })]);
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; rows: { visit: string }[] } }>(`select public.insights_tool_people(${PERIOD}, 50, 0) as out`);
    expect(rows[0]!.out.total).toBe(1);
    expect(rows[0]!.out.rows[0]!.visit).toBe(ashaVisit);
  });

  it("reads older periods from the daily totals", async () => {
    await t.asOwner();
    await t.db.query(
      `insert into public.site_days (day, visitors, tools, rashis, closed)
       values (public.ist_today() - 200, 5, '{"kundli": {"opened": 4, "used": 2, "pdf": 1}}', '{"monthly|meen": 3}', true)`,
    );
    const out = await tools("now() - interval '210 days', now() - interval '190 days', null, null");
    expect(out.exact).toBe(false);
    expect(toolOf(out, "kundli")).toEqual({ key: "kundli", opened: 4, used: 2, pdf: 1, asked: 0, booked: null, card: { seen: 0, asked: 0, book: 0, booked: null } });
    expect(out.rashis).toEqual([{ key: "monthly|meen", visitors: 3 }]);
    expect(out.before).toBeNull();
  });

  it("rolls each day's tools and signs into the daily totals", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ day: string }>("select distinct day::text from public.site_visits where visitor = $1", [B]);
    await t.db.query("select public.roll_site_day($1::date)", [rows[0]!.day]);
    const { rows: days } = await t.db.query<{ tools: Record<string, Record<string, unknown>> }>("select tools from public.site_days where day = $1::date", [rows[0]!.day]);
    expect(days[0]!.tools.milan).toEqual({ opened: 1, used: 1, pdf: 0, asked: 0, card: { seen: 0, asked: 0, book: 0 } });
  });

  it("is for the team, not clients", async () => {
    await t.asUser(asha);
    await expect(t.db.query(`select public.insights_tools(${PERIOD}, null, null)`)).rejects.toThrow(/not allowed/);
  });
});

describe("leaving", () => {
  it("moves a visit still going to now, and nothing else", async () => {
    const going = await visit({ visitor: A, ago: 10, length: 60, events: [[0, "view", "/en/"]] });
    const over = await visit({ visitor: A, ago: 120, length: 60, events: [[0, "view", "/en/"]] });
    await t.asOwner();
    const left = async (id: string, visitor: string) =>
      (await t.db.query<{ ok: boolean }>("select public.visit_left($1, $2) as ok", [id, visitor])).rows[0]!.ok;
    expect(await left(going, B)).toBe(false);
    expect(await left(going, A)).toBe(true);
    expect(await left(over, A)).toBe(false);
    const { rows } = await t.db.query<{ minutes: number }>("select extract(epoch from (last_at - started_at)) / 60 as minutes from public.site_visits where id = $1", [going]);
    expect(Math.round(rows[0]!.minutes)).toBe(10);
  });
});

describe("a person's journey", () => {
  type Person = {
    person: { id: string; name: string } | null;
    visits: number;
    views: number;
    seconds: number;
    first: { source: string; landing: string };
    rows: { id: string; landing: string; events: Event[]; booking: { id: string } | null }[];
  } | null;
  const person = async (args: string, params: unknown[]) => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: Person }>(`select public.insights_person(${args}) as out`, params);
    return rows[0]!.out;
  };

  it("shows a browser's visits, newest first", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("select id from public.site_visits where visitor = $1", [B]);
    const out = (await person("$1::uuid, null", [rows[0]!.id]))!;
    expect(out.person).toBeNull();
    expect(out.visits).toBe(1);
    expect(out.rows[0]!.events).toEqual([[0, "view", "/hi/kundli/"], [30, "view", "/hi/kundli-matching/"], [60, "tool_used", "milan"]]);
  });

  it("names a signed-in client, with their browser's visits made signed out", async () => {
    const out = (await person("null, $1", ["Asha@Example.com"]))!;
    expect(out.person).toMatchObject({ id: asha, name: "Asha Patil" });
    expect(out.visits).toBe(2);
    expect(out.rows.map((row) => row.landing)).toEqual(["/en/horoscope/", "/en/panchang/"]);
    expect(out.first.landing).toBe("/en/panchang/");
    // The signed-out visit opens the same person.
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>("select id from public.site_visits where visitor = $1 and id <> $2", [C, ashaVisit]);
    expect((await person("$1::uuid, null", [rows[0]!.id]))!.person).toMatchObject({ id: asha });
  });

  it("keeps someone else signed in on the same browser out", async () => {
    await visit({ visitor: C, ago: 20, person: ravi, events: [[0, "view", "/en/services/"]] });
    const out = (await person("null, $1", ["asha@example.com"]))!;
    expect(out.rows.map((row) => row.landing)).not.toContain("/en/services/");
  });

  it("is for the team, and needs a visit or an email", async () => {
    await t.asUser(asha);
    await expect(t.db.query("select public.insights_person(null, 'asha@example.com')")).rejects.toThrow(/not allowed/);
    await t.asUser(helper);
    await expect(t.db.query("select public.insights_person(null, null)")).rejects.toThrow(/visit or an email/);
    expect(await person("null, $1", ["nobody@example.com"])).toBeNull();
  });
});

describe("recent visitors", () => {
  it("lists people once each, newest first, with their name when signed in", async () => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; rows: { visitor: string; visits: number; person: { name: string } | null }[] } }>(
      `select public.insights_recent_visitors(${PERIOD}, null, null, 20, 0) as out`,
    );
    const out = rows[0]!.out;
    expect(out.rows.map((row) => row.visitor)).toEqual([...new Set(out.rows.map((row) => row.visitor))]);
    expect(out.total).toBe(out.rows.length);
    expect(out.rows.find((row) => row.visitor === A)!.visits).toBeGreaterThanOrEqual(2);
    expect(out.rows.find((row) => row.visitor === D)!.person).toMatchObject({ name: "Ravi Kumar" });
    const { rows: insta } = await t.db.query<{ out: { rows: { visitor: string }[] } }>(`select public.insights_recent_visitors(${PERIOD}, 'instagram', null, 20, 0) as out`);
    expect(insta[0]!.out.rows.map((row) => row.visitor)).toEqual([E]);
  });
});

describe("a tool's steps open their visits (20270103090000_insights_tool_visits.sql)", () => {
  const toolVisits = async (tool: string, step: string) => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; visitors: number; rows: { landing: string }[] } }>(
      `select public.insights_tool_visits(${PERIOD}, $1, $2, 50, 0) as out`,
      [tool, step],
    );
    return rows[0]!.out;
  };

  it("lists the visits that opened a tool, got a result, took its PDF or went on to book", async () => {
    expect((await toolVisits("kundli", "opened")).visitors).toBe(2);
    expect((await toolVisits("kundli", "used")).rows.map((row) => row.landing)).toEqual(["/en/kundli/"]);
    expect((await toolVisits("kundli", "pdf")).total).toBe(1);
    expect((await toolVisits("kundli", "booked")).rows.map((row) => row.landing)).toEqual(["/en/kundli/"]);
    expect((await toolVisits("rashifal", "used")).visitors).toBe(2);
    await expect(toolVisits("tarot", "opened")).rejects.toThrow(/unknown tool/);
    await expect(toolVisits("kundli", "liked")).rejects.toThrow(/unknown step/);
  });

  it("gives Journey's Other ways in the results and PDFs, and opens them", async () => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { side: { tool: number; toolUsed: number; toolPdf: number } } }>(`select public.insights_journey(${PERIOD}, ${BEFORE}, null, null) as out`);
    expect(rows[0]!.out.side).toMatchObject({ toolUsed: 3, toolPdf: 2 });
    const { rows: pdfs } = await t.db.query<{ out: { total: number } }>(`select public.insights_visit_rows(${PERIOD}, 'pdf', null, null, null, 50, 0) as out`);
    expect(pdfs[0]!.out.total).toBe(2);
  });
});
