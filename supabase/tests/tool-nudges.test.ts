import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JOURNEY_STEPS as S, pageSteps } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270108090000_tool_nudges.sql`: the free tools' "Ask Siddhesh" nudges as
 * the step `asked` (the tool as its detail): counted per tool on the Free
 * tools card, in the daily totals for older periods, and opening their visits.
 */

let t: TestDatabase;
let helper: string;
let ids = 0;
const uuid = () => {
  ids += 1;
  return `00000000-0000-4000-8000-${ids.toString(16).padStart(12, "0")}`;
};

type Event = [number, string, string?];

const stepsOf = (events: Event[]) =>
  events.reduce((bits, [, name, detail]) => bits | (name === "view" ? pageSteps(detail ?? "") : name in S ? S[name as keyof typeof S] : 0), 0);

/** A website visit as the backend keeps it; `ago` in minutes. */
const visit = async (visitor: string, events: Event[], ago = 60) => {
  await t.asOwner();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, device, landing, views, steps, events)
     values ($1, $2, 'VL-0000', (now() - make_interval(mins => $3)) at time zone 'Asia/Kolkata', now() - make_interval(mins => $3),
             now() - make_interval(mins => $3) + interval '2 minutes', 'google', 'mobile', $4, $5, $6, $7)`,
    [uuid(), visitor, ago, events[0]![2], events.filter((e) => e[1] === "view").length, stepsOf(events), JSON.stringify(events)],
  );
};

const PERIOD = "now() - interval '30 days', now() + interval '1 minute'";

type Tool = { key: string; opened: number; used: number; pdf: number; asked: number; booked: number | null };

const toolOf = async (key: string): Promise<Tool> => {
  await t.asUser(helper);
  const { rows } = await t.db.query<{ out: { tools: Tool[] } }>(`select public.insights_tools(${PERIOD}, null, null) as out`);
  return rows[0]!.out.tools.find((row) => row.key === key)!;
};

const A = "20000000-0000-4000-8000-00000000000a";
const B = "20000000-0000-4000-8000-00000000000b";
const C = "20000000-0000-4000-8000-00000000000c";

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // A: a Kundli result, then tapped its nudge (twice: one visitor).
  await visit(A, [[0, "view", "/en/kundli/"], [40, "tool_used", "kundli"], [60, "asked", "kundli"], [61, "whatsapp", "/en/kundli/"], [90, "asked", "kundli"]]);
  // B: a Kundli result, no nudge.
  await visit(B, [[0, "view", "/hi/kundli/"], [30, "tool_used", "kundli"]]);
  // C: read a Rashifal sign and tapped its line; a nudge naming no tool is ignored.
  await visit(C, [[0, "view", "/mr/horoscope/today/tula/"], [20, "asked", "rashifal"], [25, "asked", "tarot"]]);
}, 60_000);

afterAll(async () => {
  await t?.db.close();
});

describe("the asked step", () => {
  it("is numbered in SQL as on the website", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ flag: number }>("select flag from public.journey_steps() where step = 'asked'");
    expect(rows[0]!.flag).toBe(S.asked);
    const { rows: mask } = await t.db.query<{ m: number }>("select public.journey_extra_mask('asked') as m");
    expect(mask[0]!.m).toBe(S.asked);
  });

  it("counts each tool's visitors who tapped its nudge", async () => {
    expect(await toolOf("kundli")).toMatchObject({ opened: 2, used: 2, asked: 1 });
    expect(await toolOf("rashifal")).toMatchObject({ opened: 1, used: 1, asked: 1 });
    expect(await toolOf("milan")).toMatchObject({ opened: 0, asked: 0 });
  });

  it("keeps it in the daily totals, which older periods read", async () => {
    await t.asOwner();
    await t.db.query("select public.roll_site_day(d) from (select distinct day as d from public.site_visits) x");
    const { rows } = await t.db.query<{ tools: Record<string, Tool> }>("select tools from public.site_days order by day desc limit 1");
    expect(rows[0]!.tools.kundli).toMatchObject({ opened: 2, used: 2, pdf: 0, asked: 1 });
    expect(rows[0]!.tools.rashifal).toMatchObject({ asked: 1 });

    await t.db.query(
      `insert into public.site_days (day, visitors, tools, rashis, closed)
       values (public.ist_today() - 200, 9, '{"kundli": {"opened": 6, "used": 4, "pdf": 2, "asked": 3}}', '{}', true)`,
    );
    await t.asUser(helper);
    const { rows: old } = await t.db.query<{ out: { exact: boolean; tools: Tool[] } }>(
      "select public.insights_tools(now() - interval '210 days', now() - interval '190 days', null, null) as out",
    );
    expect(old[0]!.out.exact).toBe(false);
    expect(old[0]!.out.tools.find((row) => row.key === "kundli")).toMatchObject({ key: "kundli", opened: 6, used: 4, pdf: 2, asked: 3, booked: null });
  });

  it("opens the visits behind it", async () => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; visitors: number } }>(`select public.insights_tool_visits(${PERIOD}, 'kundli', 'asked', 50, 0) as out`);
    expect(rows[0]!.out).toMatchObject({ total: 1, visitors: 1 });
  });
});
