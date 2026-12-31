import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { readEnv } from "./env.ts";
import { callerAddress, RATE_LIMITS } from "./rate-limit.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

const env = readEnv(
  {
    SUPABASE_URL: SUPABASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
    PAYMENT_PROVIDER: "phonepe",
    PHONEPE_CLIENT_ID: "TEST_CLIENT",
    PHONEPE_CLIENT_SECRET: "phonepe-secret",
    SITE_URL: "https://vidhilikhit.example",
  },
  "node",
);
const BOOKING = "11111111-2222-4333-8444-555555555555";
const OTHER = "11111111-2222-4333-8444-666666666666";

let clock: number;
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  clock = Date.parse("2026-11-02T08:00:00+05:30");
  world = createWorld(() => clock);
  app = createApp(env, world.fetcher, () => clock);
});

const open = (id: string, headers: Record<string, string> = {}) => app.request(`/api/bookings/${id}/checkout`, { headers });
const times = async (count: number, call: () => Response | Promise<Response>) => {
  let last: Response | undefined;
  for (let index = 0; index < count; index += 1) last = await call();
  return last!;
};

describe("rate limits on the payment routes", () => {
  it("stops one booking's calls past the limit, says when to try again, and lets others go on", async () => {
    const { calls } = RATE_LIMITS.checkout.each;
    expect((await times(calls, () => open(BOOKING))).status).toBe(404);
    const refused = await open(BOOKING);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("Retry-After")).toBe("60");
    expect(await refused.json()).toMatchObject({ ok: false, error: { code: "too_many" } });
    expect((await open(OTHER)).status).toBe(404);

    clock += 61_000;
    expect((await open(BOOKING)).status).toBe(404);
  });

  it("stops one address trying many ids", async () => {
    const { calls } = RATE_LIMITS.checkout.address;
    let n = 0;
    const next = () => open(`11111111-2222-4333-8444-${String((n += 1)).padStart(12, "0")}`, { "cf-connecting-ip": "203.0.113.9" });
    expect((await times(calls, next)).status).toBe(404);
    expect((await next()).status).toBe(429);
    expect((await open(BOOKING, { "cf-connecting-ip": "203.0.113.10" })).status).toBe(404);
  });

  it("limits the payment check, new orders, the window's result and problem reports", async () => {
    const post = (path: string, body: object) => app.request(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const plan = { planId: "none", locale: "en", contact: { name: "Asha", email: "asha@example.com", phone: "+919876543210" } };
    const routes: [number, () => Response | Promise<Response>][] = [
      [RATE_LIMITS.check.each.calls, () => app.request(`/api/bookings/${BOOKING}/payment`)],
      [RATE_LIMITS.check.each.calls, () => post("/bookings/verify", { bookingId: OTHER, result: { order_id: "x" } })],
      [RATE_LIMITS.order.each.calls, () => post("/plans/order", plan)],
      [RATE_LIMITS.problem.each.calls, () => post("/payments/problem", { bookingId: BOOKING, kind: "dropped", attempt: "abcdefgh-1234" })],
      [RATE_LIMITS.checkout.each.calls, () => app.request(`/api/plans/link/${BOOKING}/checkout`)],
    ];
    for (const [calls, call] of routes) {
      expect((await times(calls, call)).status).not.toBe(429);
      expect((await call()).status).toBe(429);
    }
  });

  it("leaves room for the payment check asking every 4 seconds in two tabs", () => {
    expect(RATE_LIMITS.check.each.calls).toBeGreaterThanOrEqual((60 / 4) * 2);
  });

  it("keeps no address, email or id as it is", async () => {
    await open(BOOKING, { "cf-connecting-ip": "203.0.113.9" });
    const keys = [...world.rateLimits.keys()];
    expect(keys).toHaveLength(2);
    for (const key of keys) expect(key).toMatch(/^checkout:(address|each):[0-9a-f]{40}$/);
  });

  it("lets clients pay when the count can't be reached", async () => {
    world.settings.rateLimitDown = true;
    expect((await times(RATE_LIMITS.checkout.each.calls + 5, () => open(BOOKING))).status).toBe(404);
  });

  it("trusts Cloudflare's address before one the caller could write", () => {
    const from = (headers: Record<string, string>) => callerAddress((name) => headers[name]);
    expect(from({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1" })).toBe("203.0.113.9");
    expect(from({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })).toBe("203.0.113.9");
    expect(from({})).toBeNull();
  });
});
