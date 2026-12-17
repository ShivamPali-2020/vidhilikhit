import { beforeEach, describe, expect, it } from "vitest";
import { seoConfig } from "../../../src/config/seo.config.ts";
import type { SweepResponse } from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { readEnv } from "./env.ts";
import { DAILY_REBUILD_HEARTBEAT, INDEXNOW_HEARTBEAT } from "./site-refresh.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

/**
 * Fresh every day (docs/seo/SKILL.md): the sweep rebuilds the website once a
 * day from 00:05 India time through the deploy hook, and tells IndexNow about
 * each new production build's fresh pages, once.
 */

const HOOK = "https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/hook-123";
const SITE = "https://vidhilikhit.example";
const base = {
  SUPABASE_URL: SUPABASE,
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "razorpay-secret",
  PAYMENT_PROVIDER: "razorpay",
  RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
  CRON_SECRET: "cron-secret",
  RESEND_API_KEY: "re_test",
  SITE_URL: SITE,
  DEPLOY_HOOK_URL: HOOK,
};

const sitemap = (paths: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset>${paths.map((path) => `<url><loc>${SITE}${path}</loc></url>`).join("")}</urlset>`;
const pages = [
  "/en/",
  "/en/horoscope/",
  "/mr/horoscope/today/tula/",
  "/hi/horoscope/tomorrow/dhanu/",
  "/en/horoscope/weekly/kanya/",
  "/en/horoscope/monthly/kanya/",
  "/en/panchang/",
  "/en/kundli/",
];

let clock: number;
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

const appWith = (extra: Record<string, string> = {}) => createApp(readEnv({ ...base, ...extra }, "node"), world.fetcher, () => clock);
const sweep = async (on = app) =>
  (await (await on.request("/api/cron/sweep", { method: "POST", headers: { "x-cron-secret": "cron-secret" } })).json()) as SweepResponse;
const heartbeat = (name: string) => world.tables.job_heartbeats?.find((row) => row.name === name)?.ran_at;
const built = (builtAt: string, siteEnv = "production") => {
  world.settings.siteFiles["/build-info.json"] = JSON.stringify({ builtAt, siteEnv });
};

beforeEach(() => {
  clock = Date.parse("2026-12-17T00:05:00+05:30");
  world = createWorld(() => clock);
  app = appWith();
  world.settings.siteFiles["/sitemap.xml"] = sitemap(pages);
});

describe("the daily rebuild", () => {
  it("starts once a day from 00:05 India time", async () => {
    clock = Date.parse("2026-12-17T00:00:00+05:30");
    expect((await sweep()).siteRebuilt).toBe(false);
    expect(world.deployHooks).toEqual([]);

    clock = Date.parse("2026-12-17T00:05:00+05:30");
    expect((await sweep()).siteRebuilt).toBe(true);
    expect(world.deployHooks).toEqual([HOOK]);
    expect(heartbeat(DAILY_REBUILD_HEARTBEAT)).toBe(new Date(clock).toISOString());

    clock = Date.parse("2026-12-17T23:55:00+05:30");
    expect((await sweep()).siteRebuilt).toBe(false);
    clock = Date.parse("2026-12-18T00:05:00+05:30");
    expect((await sweep()).siteRebuilt).toBe(true);
    expect(world.deployHooks).toHaveLength(2);
  });

  it("is tried again next sweep when Cloudflare refuses, and skipped without a hook", async () => {
    world.settings.deployHookStatus = 500;
    expect((await sweep()).siteRebuilt).toBe(false);
    expect(heartbeat(DAILY_REBUILD_HEARTBEAT)).toBeUndefined();
    world.settings.deployHookStatus = 200;
    clock += 5 * 60_000;
    expect((await sweep()).siteRebuilt).toBe(true);

    world = createWorld(() => clock);
    expect((await sweep(appWith({ DEPLOY_HOOK_URL: "" }))).siteRebuilt).toBe(false);
    expect(world.deployHooks).toEqual([]);
  });

  it("starts late in the day if the sweep missed midnight", async () => {
    clock = Date.parse("2026-12-17T09:30:00+05:30");
    expect((await sweep()).siteRebuilt).toBe(true);
  });
});

describe("IndexNow", () => {
  it("sends a new production build's fresh pages once, with the site's key", async () => {
    built("2026-12-16T18:38:00.000Z"); // 00:08 IST on Thursday 17 December
    expect((await sweep()).indexNow).toBe(4);
    expect(world.indexNow).toEqual([
      {
        host: "vidhilikhit.example",
        key: seoConfig.indexNowKey,
        keyLocation: `${SITE}/${seoConfig.indexNowKey}.txt`,
        urlList: [`${SITE}/en/horoscope/`, `${SITE}/mr/horoscope/today/tula/`, `${SITE}/hi/horoscope/tomorrow/dhanu/`, `${SITE}/en/panchang/`],
      },
    ]);
    expect(heartbeat(INDEXNOW_HEARTBEAT)).toBe("2026-12-16T18:38:00.000Z");

    clock += 5 * 60_000;
    expect((await sweep()).indexNow).toBe(0);
    expect(world.indexNow).toHaveLength(1);
  });

  it("adds the weekly pages on Mondays and the monthly ones on the 1st", async () => {
    built("2026-12-20T18:40:00.000Z"); // Monday 21 December, India
    await sweep();
    expect(world.indexNow[0]?.urlList).toContain(`${SITE}/en/horoscope/weekly/kanya/`);
    expect(world.indexNow[0]?.urlList).not.toContain(`${SITE}/en/horoscope/monthly/kanya/`);

    built("2026-12-31T18:40:00.000Z"); // Friday 1 January 2027, India
    clock = Date.parse("2027-01-01T00:15:00+05:30");
    await sweep();
    expect(world.indexNow[1]?.urlList).toContain(`${SITE}/en/horoscope/monthly/kanya/`);
    expect(world.indexNow[1]?.urlList).not.toContain(`${SITE}/en/horoscope/weekly/kanya/`);
  });

  it("never pings for a preview site, an unreadable site or an old build", async () => {
    built("2026-12-16T18:38:00.000Z", "preview");
    expect((await sweep()).indexNow).toBe(0);
    delete world.settings.siteFiles["/build-info.json"];
    expect((await sweep()).indexNow).toBe(0);
    world.tables.job_heartbeats!.push({ name: INDEXNOW_HEARTBEAT, ran_at: "2026-12-16T18:38:00.000Z" });
    built("2026-12-16T18:38:00.000Z");
    expect((await sweep()).indexNow).toBe(0);
    expect(world.indexNow).toEqual([]);
  });

  it("tries again next sweep when IndexNow refuses", async () => {
    built("2026-12-16T18:38:00.000Z");
    world.settings.indexNowStatus = 429;
    expect((await sweep()).indexNow).toBe(0);
    expect(heartbeat(INDEXNOW_HEARTBEAT)).toBeUndefined();
    world.settings.indexNowStatus = 202;
    expect((await sweep()).indexNow).toBe(4);
  });
});
