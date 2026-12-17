import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SweepResponse } from "../../../src/types/api.ts";
import type { UrgentFacts } from "../../../src/types/urgent.ts";
import { createApp } from "./app.ts";
import { readEnv } from "./env.ts";
import { urgentMessage } from "./insights/urgent.ts";
import { toBase64Url } from "./push/webpush.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

/**
 * Insights' urgent pushes (docs/dashboard/SKILL.md → Insights → Urgent
 * pushes): the sweep pushes each alert once, to the devices of everyone with
 * Urgent alerts on; holds all but expiring requests at night; pushes a
 * failing gateway at most once in 3 hours; and sends nothing without VAPID
 * keys. Which facts make an alert is tested in `src/lib/insights/urgent.test.ts`.
 */

let vapid: { publicKey: string; privateKey: string };
let device: { p256dh: string; auth: string };

beforeAll(async () => {
  const signing = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", signing.privateKey);
  vapid = { publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey("raw", signing.publicKey))), privateKey: jwk.d ?? "" };
  const browser = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  device = { p256dh: toBase64Url(new Uint8Array(await crypto.subtle.exportKey("raw", browser.publicKey))), auth: toBase64Url(crypto.getRandomValues(new Uint8Array(16))) };
});

const envWith = (keys: boolean) =>
  readEnv(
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
      ...(keys ? { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey } : {}),
    },
    "node",
  );

const MORNING = Date.parse("2026-12-15T10:00:00+05:30");
const NIGHT = Date.parse("2026-12-15T23:00:00+05:30");
const MINUTE = 60_000;

const facts = (more: Partial<UrgentFacts>): UrgentFacts => ({
  failing: [],
  paid: 0,
  expiring: [],
  quiet: { lastId: null, lastAt: null, keptFrom: null, recent: 0, usualGapHours: null, visitsFrom: null, visitorsSince: 0, daysSince: null, usualVisitors: 0 },
  ...more,
});
const expiring = (at: number) => ({
  id: "booking-1",
  name: "Asha Patil",
  service: "career-consultation",
  startsAt: "2026-12-17T04:30:00.000Z",
  confirmBy: new Date(at + 90 * MINUTE).toISOString(),
});

let clock: number;
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

const start = (keys = true) => {
  world = createWorld(() => clock);
  app = createApp(envWith(keys), world.fetcher, () => clock);
  world.tables.admin_emails = [
    { email: "owner@example.com", is_owner: true, notify: null, weekly_email: false, weekly_locale: "en", urgent_push: true },
    { email: "helper@example.com", is_owner: false, notify: null, weekly_email: null, weekly_locale: "en", urgent_push: false },
  ];
  world.tables.push_subscriptions = ["owner", "helper"].map((who) => ({
    id: `sub-${who}`,
    user_id: `user-${who}`,
    email: `${who}@example.com`,
    endpoint: `https://push.example/${who}`,
    ...device,
    locale: "en",
  }));
};

beforeEach(() => {
  clock = MORNING;
  start();
});

const sweep = async () =>
  (await (await app.request("/api/cron/sweep", { method: "POST", headers: { "Content-Type": "application/json", "x-cron-secret": "cron-secret" }, body: "{}" })).json()) as SweepResponse;
const pushedTo = (who: string) => world.pushes.filter((push) => push.endpoint === `https://push.example/${who}`).length;

describe("urgent pushes", () => {
  it("push a request about to expire once, even at night, only to people with Urgent alerts on", async () => {
    clock = NIGHT;
    world.tables.insights_urgent = [facts({ expiring: [expiring(NIGHT)] })];
    expect((await sweep()).urgentPushes).toBe(1);
    expect(pushedTo("owner")).toBe(1);
    expect(pushedTo("helper")).toBe(0);
    clock += 5 * MINUTE;
    expect((await sweep()).urgentPushes).toBe(0);
    expect(pushedTo("owner")).toBe(1);
  });

  it("hold failing payments at night, then push each gateway at most once in 3 hours", async () => {
    world.tables.insights_urgent = [facts({ failing: [{ gateway: "cashfree", failed: 4, people: 3 }] })];
    clock = NIGHT;
    expect((await sweep()).urgentPushes).toBe(0);
    clock = MORNING;
    expect((await sweep()).urgentPushes).toBe(1);
    clock += 2 * 60 * MINUTE;
    expect((await sweep()).urgentPushes).toBe(0);
    clock = MORNING + 3 * 60 * MINUTE + 5 * MINUTE;
    expect((await sweep()).urgentPushes).toBe(1);
    expect(pushedTo("owner")).toBe(2);
  });

  it("send nothing, and claim nothing, without VAPID keys", async () => {
    start(false);
    world.tables.insights_urgent = [facts({ expiring: [expiring(MORNING)] })];
    expect((await sweep()).urgentPushes).toBe(0);
    expect(world.tables.insights_alerts_sent).toEqual([]);
    expect(world.pushes).toHaveLength(0);
  });

  it("word each alert and open the page that helps", () => {
    const gateway = (id: string) => (id === "cashfree" ? "Cashfree" : id);
    const service = (slug: string) => (slug === "career-consultation" ? "Career Consultation" : slug);
    const failing = urgentMessage({ kind: "failing", key: "cashfree|1", gateway: "cashfree", failed: 4, people: 3 }, gateway, service);
    expect(failing.title).toBe("Payments are failing at Cashfree");
    expect(failing.body).toContain("4 tries from 3 people failed in the last hour");
    expect(failing.url).toBe("/dashboard/insights/?tab=payments&period=month");
    const request = urgentMessage({ kind: "expiring", key: "booking-1", ...expiring(Date.parse("2026-12-15T10:00:00+05:30")) }, gateway, service);
    expect(request.title).toBe("Confirm Asha Patil's request soon");
    expect(request.body).toMatch(/^Career Consultation · Thursday, 17 December 2026 at 10:00 am IST\. If it isn't confirmed by 11:30 am, it's declined and refunded\.$/i);
    expect(request.url).toBe("/dashboard/booking/?id=booking-1");
    const quiet = urgentMessage({ kind: "quiet", key: "booking-9", days: 5, lastAt: "2026-12-10T06:00:00.000Z" }, gateway, service);
    expect(quiet.title).toBe("No bookings for 5 days");
    expect(quiet.body).toContain("since 10 Dec");
    expect(quiet.url).toBe("/dashboard/insights/?tab=journey&period=month");
    expect(new Set([failing.tag, request.tag, quiet.tag]).size).toBe(3);
  });
});
