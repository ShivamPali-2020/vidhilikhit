import { beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270104090000_live_now.sql`: when a visit was last seen (every beacon,
 * every ping; cleared when it leaves), who's on the website now (the Live
 * page and the menu's badge), and Recent visitors' search and signed-in only.
 */

let t: TestDatabase;
let helper: string;
let asha: string;

const A = "20000000-0000-4000-8000-00000000000a";
const B = "20000000-0000-4000-8000-00000000000b";
const C = "20000000-0000-4000-8000-00000000000c";
const D = "20000000-0000-4000-8000-00000000000d";
const visitOf = (browser: string) => browser.replace(/^2/, "3");

type LiveRow = { visitor: string; visit: string; page: string; pageAt: string; views: number; steps: number; person: { name: string } | null; linkName: string | null };
type Live = { count: number; today: number; rows: LiveRow[] };

/** A visit `ago` minutes old, its last page or step `quiet` minutes ago, seen `seen` minutes ago (null: left). */
const visit = async (browser: string, options: { ago: number; quiet: number; seen: number | null; events: [number, string, string?][]; ref?: string; person?: string }) => {
  const id = visitOf(browser);
  await t.asOwner();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, device, landing, views, steps, events)
     values ($1, $2, $3, (now() - make_interval(mins => $4)) at time zone 'Asia/Kolkata', now() - make_interval(mins => $4), now() - make_interval(mins => $5),
             'google', 'mobile', '/en/', $6, 4, $7)`,
    [id, browser, options.ref ?? "VL-0000", options.ago, options.quiet, options.events.filter((event) => event[1] === "view").length, JSON.stringify(options.events)],
  );
  // Seen is set by the trigger on insert; put it where the test wants it.
  await t.db.query("update public.site_visits set seen_at = case when $2::integer is null then null else now() - make_interval(mins => $2::integer) end where id = $1", [id, options.seen]);
  if (options.person) await t.db.query("insert into public.visit_people (visit, person) values ($1, $2)", [id, options.person]);
  return id;
};

const seenAt = async (id: string) => {
  await t.asOwner();
  const { rows } = await t.db.query<{ seen_at: Date | null; last_at: Date }>("select seen_at, last_at from public.site_visits where id = $1", [id]);
  return rows[0]!;
};

const live = async () => {
  await t.asUser(helper);
  const { rows } = await t.db.query<{ out: Live }>("select public.insights_live() as out");
  return rows[0]!.out;
};

beforeAll(async () => {
  t = await createTestDatabase();
  await t.createUser("siddhesh@example.com");
  helper = await t.createUser("helper@example.com");
  asha = await t.createUser("asha@example.com");
  await t.asOwner();
  await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true), ('helper@example.com', 'Helper', false)");
  await t.db.query("update public.profiles set full_name = 'Asha Patil' where id = $1", [asha]);

  // A: Asha, signed in, on a booking page now (seen a minute ago).
  await visit(A, { ago: 6, quiet: 1, seen: 1, person: asha, ref: "VL-7K2QM8", events: [[0, "view", "/en/"], [200, "view", "/en/book/career-consultation/"], [260, "time", "career-consultation"]] });
  // B: reading one long page: no page or step for 10 minutes, but pinged 30 s ago.
  await visit(B, { ago: 12, quiet: 10, seen: 0, events: [[0, "view", "/hi/kundli/"]] });
  // C: seen 5 minutes ago: gone.
  await visit(C, { ago: 20, quiet: 5, seen: 5, events: [[0, "view", "/en/"]] });
  // D: left (a leave beacon).
  await visit(D, { ago: 3, quiet: 1, seen: null, events: [[0, "view", "/en/services/"]] });
});

describe("seen", () => {
  it("is set by every beacon with pages or steps", async () => {
    await t.asOwner();
    await t.db.query("update public.site_visits set seen_at = null where id = $1", [visitOf(C)]);
    await t.db.query("update public.site_visits set views = views + 1, last_at = now() where id = $1", [visitOf(C)]);
    expect((await seenAt(visitOf(C))).seen_at).not.toBeNull();
    await t.db.query("update public.site_visits set seen_at = now() - interval '5 minutes' where id = $1", [visitOf(C)]);
  });

  it("is set by a ping, which never moves the visit's last moment or revives an ended visit", async () => {
    await t.asOwner();
    const before = await seenAt(visitOf(B));
    await t.db.query("update public.site_visits set seen_at = null where id = $1", [visitOf(B)]);
    const { rows } = await t.db.query<{ ok: boolean }>("select public.visit_seen($1, $2) as ok", [visitOf(B), B]);
    expect(rows[0]!.ok).toBe(true);
    const after = await seenAt(visitOf(B));
    expect(after.seen_at).not.toBeNull();
    expect(after.last_at.getTime()).toBe(before.last_at.getTime());
    // The wrong browser, or a visit quiet for over 30 minutes: nothing.
    expect((await t.db.query<{ ok: boolean }>("select public.visit_seen($1, $2) as ok", [visitOf(B), A])).rows[0]!.ok).toBe(false);
    const old = await visit("20000000-0000-4000-8000-0000000000ee", { ago: 50, quiet: 40, seen: null, events: [[0, "view", "/en/"]] });
    expect((await t.db.query<{ ok: boolean }>("select public.visit_seen($1, $2) as ok", [old, "20000000-0000-4000-8000-0000000000ee"])).rows[0]!.ok).toBe(false);
  });

  it("is cleared by a leave beacon, which still moves the visit's end", async () => {
    const id = await visit("20000000-0000-4000-8000-0000000000ff", { ago: 4, quiet: 2, seen: 0, events: [[0, "view", "/en/"]] });
    const before = await seenAt(id);
    await t.asOwner();
    await t.db.query("select public.visit_left($1, $2)", [id, "20000000-0000-4000-8000-0000000000ff"]);
    const after = await seenAt(id);
    expect(after.seen_at).toBeNull();
    expect(after.last_at.getTime()).toBeGreaterThan(before.last_at.getTime());
    // A later beacon with a page brings them back.
    await t.db.query("update public.site_visits set views = views + 1 where id = $1", [id]);
    expect((await seenAt(id)).seen_at).not.toBeNull();
    await t.db.query("delete from public.site_visits where id = $1", [id]);
  });

  it("is never sent from the browser: only the backend may ping or leave", async () => {
    await t.asUser(asha);
    await expect(t.db.query("select public.visit_seen($1, $2)", [visitOf(A), A])).rejects.toThrow(/permission denied/);
  });
});

describe("live now", () => {
  it("lists everyone seen in the last 2 minutes, newest arrival first, with the page they're on", async () => {
    const out = await live();
    expect(out.rows.map((row) => row.visitor)).toEqual([A, B]);
    expect(out.count).toBe(2);
    const asha = out.rows[0]!;
    expect(asha).toMatchObject({ page: "/en/book/career-consultation/", views: 2, person: { name: "Asha Patil" } });
    // On that page since 200 s into the visit.
    await t.asOwner();
    const { rows } = await t.db.query<{ started_at: Date }>("select started_at from public.site_visits where id = $1", [visitOf(A)]);
    expect(Date.parse(asha.pageAt) - rows[0]!.started_at.getTime()).toBe(200_000);
    expect(out.rows[1]).toMatchObject({ page: "/hi/kundli/", person: null });
    expect(out.today).toBeGreaterThanOrEqual(4);
  });

  it("counts them for the menu's badge", async () => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ n: number }>("select public.insights_live_count() as n");
    expect(rows[0]!.n).toBe(2);
  });

  it("is for the owners and the team only", async () => {
    await t.asUser(asha);
    await expect(t.db.query("select public.insights_live()")).rejects.toThrow(/not allowed/);
    await expect(t.db.query("select public.insights_live_count()")).rejects.toThrow(/not allowed/);
  });
});

describe("recent visitors: search and signed-in only", () => {
  const recent = async (signed: boolean, search: string | null) => {
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number; rows: { visitor: string; seenAt: string | null }[] } }>(
      "select public.insights_recent_visitors(now() - interval '1 day', now() + interval '1 minute', null, null, 20, 0, $1, $2) as out",
      [signed, search],
    );
    return rows[0]!.out;
  };

  it("keeps signed-in clients only when asked", async () => {
    expect((await recent(false, null)).total).toBeGreaterThanOrEqual(4);
    expect((await recent(true, null)).rows.map((row) => row.visitor)).toEqual([A]);
  });

  it("finds a client by name or email, and anyone by their website code", async () => {
    expect((await recent(false, "asha")).rows.map((row) => row.visitor)).toEqual([A]);
    expect((await recent(false, "ASHA@example")).rows.map((row) => row.visitor)).toEqual([A]);
    expect((await recent(false, "vl-7k2qm8")).rows.map((row) => row.visitor)).toEqual([A]);
    expect((await recent(false, "7K2QM8")).rows.map((row) => row.visitor)).toEqual([A]);
    // An older 4-character code: the start of today's.
    expect((await recent(false, "VL-7K2Q")).rows.map((row) => row.visitor)).toEqual([A]);
    expect((await recent(false, "7K2QM9")).total).toBe(0);
    expect((await recent(false, "nobody")).total).toBe(0);
  });

  it("says when each was last seen, and still answers the old call", async () => {
    const out = await recent(false, null);
    expect(out.rows.find((row) => row.visitor === A)!.seenAt).not.toBeNull();
    expect(out.rows.find((row) => row.visitor === D)!.seenAt).toBeNull();
    await t.asUser(helper);
    const { rows } = await t.db.query<{ out: { total: number } }>("select public.insights_recent_visitors(now() - interval '1 day', now() + interval '1 minute', null, null, 20, 0) as out");
    expect(rows[0]!.out.total).toBeGreaterThanOrEqual(4);
  });
});
