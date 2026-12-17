import { beforeEach, describe, expect, it } from "vitest";
import type { SweepResponse, WeeklyTestResponse } from "../../../src/types/api.ts";
import type { WeeklyInsights } from "../../../src/types/weekly.ts";
import { createApp } from "./app.ts";
import { findingText, rangeText, sourceLabel, weeklyEmail } from "./emails/weekly-email.ts";
import { readEnv } from "./env.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

/**
 * Insights' Monday email (docs/dashboard/SKILL.md → Insights → The Monday
 * email): on Monday from 8:00 India time the sweep emails each owner with it
 * on, in their language, once a week; a failed send is tried again; team
 * members never get it; and an owner can send themselves a test.
 */

const env = readEnv(
  {
    SUPABASE_URL: SUPABASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
    RAZORPAY_KEY_ID: "rzp_test_key",
    RAZORPAY_KEY_SECRET: "razorpay-secret",
    PAYMENT_PROVIDER: "razorpay",
    RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
    CRON_SECRET: "cron-secret",
    RESEND_API_KEY: "re_test",
    SITE_URL: "https://vidhilikhit.example",
    ALLOWED_ORIGINS: "https://vidhilikhit.example,http://localhost:3000",
  },
  "node",
);

const MONDAY_8 = Date.parse("2026-12-14T08:00:00+05:30");
const SITE = "https://vidhilikhit.example";

const busyWeek: WeeklyInsights = {
  exact: true,
  now: { bookings: 12, money: 2_400_000, visitors: 340, newClients: 6 },
  before: { bookings: 6, money: 1_000_000, visitors: 300, newClients: 5 },
  best: { bookings: false, money: true },
  sources: [{ key: "instagram", bookings: 5 }],
  offers: [{ name: "Diwali", code: "DIWALI", uses: 4, newClients: 3 }],
  failures: { week: 1, usual: 2 },
  drifting: { now: 9, before: 8 },
  todo: { requests: 2, refunds: 0, interested: 3, ending: 1, drifting: 9 },
};

let clock: number;
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  clock = MONDAY_8;
  world = createWorld(() => clock);
  app = createApp(env, world.fetcher, () => clock);
  world.tables.admin_emails = [
    { email: "owner@example.com", is_owner: true, notify: null, weekly_email: null, weekly_locale: "en", urgent_push: true },
    { email: "second@example.com", is_owner: true, notify: null, weekly_email: null, weekly_locale: "mr", urgent_push: true },
    { email: "off@example.com", is_owner: true, notify: null, weekly_email: false, weekly_locale: "en", urgent_push: true },
    { email: "helper@example.com", is_owner: false, notify: null, weekly_email: true, weekly_locale: "en", urgent_push: true },
  ];
  world.tables.insights_weekly = [busyWeek as unknown as Record<string, unknown>];
});

const post = (path: string, body: unknown, token?: string, headers: Record<string, string> = {}) =>
  app.request(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: JSON.stringify(body),
  });
const sweep = async () => (await (await post("/cron/sweep", {}, undefined, { "x-cron-secret": "cron-secret" })).json()) as SweepResponse;
const weeklies = () => world.emails.filter((email) => email.key.startsWith("weekly-"));

describe("the Monday email", () => {
  it("goes to each owner with it on, in their language, once a week", async () => {
    clock = Date.parse("2026-12-14T07:55:00+05:30");
    expect((await sweep()).weeklyEmails).toBe(0);
    clock = MONDAY_8;
    expect((await sweep()).weeklyEmails).toBe(2);
    expect(weeklies().map((email) => email.to).sort()).toEqual(["owner@example.com", "second@example.com"]);
    const english = weeklies().find((email) => email.to === "owner@example.com")!;
    expect(english.subject).toBe("Your week at Vidhilikhit: 7–13 Dec 2026");
    expect(english.key).toBe("weekly-2026-12-07|owner@example.com");
    expect(english.text).toContain("Bookings: 12 (▲ 100%; Before: 6)");
    expect(english.text).toContain("1. Your best week for money in a year: ₹24,000.");
    expect(english.text).toContain("Diwali (DIWALI) won the most new clients: 3.");
    expect(english.text).toContain("Requests waiting to be confirmed: 2 https://vidhilikhit.example/dashboard/bookings/?tab=requests");
    expect(english.html).toContain(`${SITE}/dashboard/insights/?tab=revenue&amp;period=custom&amp;from=2026-12-07&amp;to=2026-12-13`);
    expect(english.html).toContain(`${SITE}/dashboard/team/`);
    const marathi = weeklies().find((email) => email.to === "second@example.com")!;
    expect(marathi.subject).toContain("विधिलिखितमधील तुमचा आठवडा");
    expect(marathi.html).toContain('lang="mr"');
    // Later sweeps that Monday send nothing more; nor does Tuesday.
    clock += 3_600_000;
    expect((await sweep()).weeklyEmails).toBe(0);
    clock = Date.parse("2026-12-15T09:00:00+05:30");
    expect((await sweep()).weeklyEmails).toBe(0);
    expect(weeklies()).toHaveLength(2);
    // The next Monday is a new week.
    clock = Date.parse("2026-12-21T08:05:00+05:30");
    expect((await sweep()).weeklyEmails).toBe(2);
  });

  it("is tried again on the next sweep when the email service is down", async () => {
    world.settings.emailDown = true;
    expect((await sweep()).weeklyEmails).toBe(0);
    expect(world.tables.insights_alerts_sent).toEqual([]);
    world.settings.emailDown = false;
    clock += 5 * 60_000;
    expect((await sweep()).weeklyEmails).toBe(2);
  });

  it("lets an owner send themselves a test, in their language, whatever their switch says", async () => {
    world.tables.admin_emails![0]!.weekly_email = false;
    const response = await post("/admin/insights/weekly-test", {}, "owner-token");
    expect(response.status).toBe(200);
    expect((await response.json()) as WeeklyTestResponse).toEqual({ ok: true, to: "owner@example.com" });
    const [test] = weeklies();
    expect(test!.subject).toBe("[Test] Your week at Vidhilikhit: 7–13 Dec 2026");
    // A test claims nothing: the real one still goes.
    expect(world.tables.insights_alerts_sent).toEqual([]);
    expect((await post("/admin/insights/weekly-test", {}, "team-token")).status).toBe(403);
    expect((await post("/admin/insights/weekly-test", {}, "client-token")).status).toBe(403);
    world.settings.emailDown = true;
    expect((await post("/admin/insights/weekly-test", {}, "owner-token")).status).toBe(502);
  });
});

describe("the Monday email's words", () => {
  const range = { monday: "2026-12-28", sunday: "2027-01-03", from: "", to: "" };

  it("writes the week, sources and findings in each language", () => {
    expect(rangeText({ monday: "2026-12-07", sunday: "2026-12-13", from: "", to: "" }, "en")).toBe("7–13 Dec 2026");
    expect(rangeText(range, "en")).toBe("28 Dec–3 Jan 2027");
    expect(sourceLabel("youtube")).toBe("YouTube");
    expect(sourceLabel("news-letter")).toBe("News letter");
    expect(findingText({ key: "down", metric: "visitors", now: 40, before: 100, percent: 60 }, "en")).toBe("Visitors fell 60% to 40 (from 100).");
    expect(findingText({ key: "failures", count: 6, usual: 2 }, "hi")).toContain("पेमेंट 6 बार नाकाम हुए");
    expect(findingText({ key: "source", source: "google", count: 3 }, "mr")).toBe("सर्वाधिक बुकिंग Google कडून आल्या: 3.");
  });

  it("says a quiet week was quiet, and that nothing is waiting", () => {
    const quiet: WeeklyInsights = { ...busyWeek, now: { bookings: 0, money: 0, visitors: 0, newClients: 0 }, todo: { requests: 0, refunds: 0, interested: 0, ending: 0, drifting: 0 } };
    const email = weeklyEmail({ week: quiet, range, locale: "en", siteUrl: SITE });
    expect(email.text).toContain("A quiet week: no bookings, no money in and no visitors.");
    expect(email.text).toContain("Nothing is waiting on you. Have a good week!");
    expect(email.text).not.toContain("What stood out");
  });
});
