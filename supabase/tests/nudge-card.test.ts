import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JOURNEY_STEPS as S, pageSteps } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270109090000_nudge_card.sql`: the corner nudge card's steps (`nudged`,
 * `nudge_ask`, `nudge_book`, the tool as their detail), counted per tool as
 * `card { seen, asked, book, booked }` on the Free tools card, in the daily
 * totals for older periods, and opening the visits that saw it.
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

type Card = { seen: number; asked: number; book: number; booked: number | null };
type Tool = { key: string; asked: number; card: Card };

const toolOf = async (key: string): Promise<Tool> => {
  await t.asUser(helper);
  const { rows } = await t.db.query<{ out: { tools: Tool[] } }>(`select public.insights_tools(${PERIOD}, null, null) as out`);
  return rows[0]!.out.tools.find((row) => row.key === key)!;
};

const A = "30000000-0000-4000-8000-00000000000a";
const B = "30000000-0000-4000-8000-00000000000b";
const C = "30000000-0000-4000-8000-00000000000c";
const D = "30000000-0000-4000-8000-00000000000d";

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");

  // A: saw the Kundli card and asked from it (the website also says `asked`), then booked on a later visit.
  await visit(A, [[0, "view", "/en/kundli/"], [40, "tool_used", "kundli"], [70, "nudged", "kundli"], [80, "asked", "kundli"], [80, "nudge_ask", "kundli"]], 120);
  await visit(A, [[0, "view", "/en/book/match-making/"], [200, "booked"]], 30);
  // B: saw the Kundli card and tapped Book from it; asked from the inline link too.
  await visit(B, [[0, "view", "/hi/kundli/"], [30, "tool_used", "kundli"], [50, "asked", "kundli"], [70, "nudged", "kundli"], [75, "nudge_book", "kundli"]]);
  // C: saw the card on a Rashifal page and closed it; a card naming no tool is ignored.
  await visit(C, [[0, "view", "/mr/horoscope/today/tula/"], [90, "nudged", "rashifal"], [95, "nudged", "tarot"]]);
  // D: asked from the inline link only, never saw the card.
  await visit(D, [[0, "view", "/en/kundli/"], [30, "tool_used", "kundli"], [40, "asked", "kundli"]]);
}, 60_000);

afterAll(async () => {
  await t?.db.close();
});

describe("the nudge card's steps", () => {
  it("are numbered in SQL as on the website", async () => {
    await t.asOwner();
    for (const step of ["nudged", "nudge_ask", "nudge_book"] as const) {
      const { rows } = await t.db.query<{ flag: number }>("select flag from public.journey_steps() where step = $1", [step]);
      expect(rows[0]!.flag, step).toBe(S[step]);
      const { rows: mask } = await t.db.query<{ m: number }>("select public.journey_extra_mask($1) as m", [step]);
      expect(mask[0]!.m, step).toBe(S[step]);
    }
  });

  it("counts who saw it, asked and tapped Book from it, and booked after, apart from the inline links", async () => {
    const kundli = await toolOf("kundli");
    expect(kundli.asked).toBe(3);
    expect(kundli.card).toEqual({ seen: 2, asked: 1, book: 1, booked: 1 });
    expect((await toolOf("rashifal")).card).toEqual({ seen: 1, asked: 0, book: 0, booked: 0 });
    expect((await toolOf("milan")).card).toEqual({ seen: 0, asked: 0, book: 0, booked: 0 });
  });

  it("keeps it in the daily totals, which older periods read (without booked)", async () => {
    await t.asOwner();
    await t.db.query("select public.roll_site_day(d) from (select distinct day as d from public.site_visits) x");
    // Summed over the days the visits fell on (A's first visit may be on the day before, near midnight).
    const { rows } = await t.db.query<{ seen: number; asked: number; book: number }>(
      `select sum((tools -> 'kundli' -> 'card' ->> 'seen')::int)::int as seen, sum((tools -> 'kundli' -> 'card' ->> 'asked')::int)::int as asked,
              sum((tools -> 'kundli' -> 'card' ->> 'book')::int)::int as book
         from public.site_days where day in (select distinct day from public.site_visits)`,
    );
    expect(rows[0]).toEqual({ seen: 2, asked: 1, book: 1 });

    await t.db.query(
      `insert into public.site_days (day, visitors, tools, rashis, closed)
       values (public.ist_today() - 200, 9, '{"kundli": {"opened": 6, "used": 4, "pdf": 2, "asked": 3, "card": {"seen": 5, "asked": 2, "book": 1}}}', '{}', true)`,
    );
    await t.asUser(helper);
    const { rows: old } = await t.db.query<{ out: { tools: Tool[] } }>("select public.insights_tools(now() - interval '210 days', now() - interval '190 days', null, null) as out");
    expect(old[0]!.out.tools.find((row) => row.key === "kundli")!.card).toEqual({ seen: 5, asked: 2, book: 1, booked: null });
  });

  it("opens the visits that saw it", async () => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; visitors: number } }>(`select public.insights_tool_visits(${PERIOD}, 'kundli', 'card', 50, 0) as out`);
    expect(rows[0]!.out).toMatchObject({ total: 2, visitors: 2 });
  });
});
