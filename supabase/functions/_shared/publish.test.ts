import { beforeEach, describe, expect, it } from "vitest";
import type { AvailabilityResponse, CreateOrderResponse, PublishResponse, PublishStatusResponse } from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { hmacHex } from "./crypto.ts";
import { readEnv } from "./env.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

const HOOK = "https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/hook-123";
const base = {
  SUPABASE_URL: SUPABASE,
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
  RAZORPAY_KEY_ID: "rzp_test_key",
  RAZORPAY_KEY_SECRET: "razorpay-secret",
  PAYMENT_PROVIDER: "razorpay",
  RESEND_API_KEY: "re_test",
  SITE_URL: "https://vidhilikhit.example",
};
const clock = Date.parse("2026-11-02T08:00:00+05:30");

let world: ReturnType<typeof createWorld>;
beforeEach(() => {
  world = createWorld(() => clock);
});

const appWith = (extra: Record<string, string> = {}) => createApp(readEnv({ ...base, DEPLOY_HOOK_URL: HOOK, ...extra }, "node"), world.fetcher, () => clock);
const publish = (app: ReturnType<typeof appWith>, token = "owner-token") =>
  app.request("/api/content/publish", { method: "POST", headers: { Authorization: `Bearer ${token}` } });

describe("publishing the dashboard's content", () => {
  it("makes every saved draft live, logs who did it, and rebuilds the site", async () => {
    world.tables.site_content!.push(
      { key: "site", draft: { contact: { whatsapp: "+919800011111" } }, published: {} },
      { key: "services:hi", draft: { items: {} }, published: { items: {} } },
    );
    const response = await publish(appWith());
    expect(response.status).toBe(200);
    expect((await response.json()) as PublishResponse).toEqual({ ok: true, publishedAt: new Date(clock).toISOString(), keys: ["site"], build: "started" });
    expect(world.tables.site_content![0]).toMatchObject({ published: { contact: { whatsapp: "+919800011111" } } });
    expect(world.tables.content_publishes).toEqual([{ published_at: new Date(clock).toISOString(), published_by: "user-owner", keys: ["site"] }]);
    expect(world.deployHooks).toEqual([HOOK]);
  });

  it("says when the site can't rebuild: no hook yet, or Cloudflare refused", async () => {
    expect(((await (await publish(appWith({ DEPLOY_HOOK_URL: "" }))).json()) as PublishResponse).build).toBe("not_configured");
    world.settings.deployHookStatus = 500;
    expect(((await (await publish(appWith())).json()) as PublishResponse).build).toBe("failed");
    const status = await appWith({ DEPLOY_HOOK_URL: "" }).request("/api/content/publish", { headers: { Authorization: "Bearer owner-token" } });
    expect((await status.json()) as PublishStatusResponse).toEqual({ ok: true, deployHook: false });
  });

  it("is for the owner and admins only", async () => {
    expect((await publish(appWith(), "client-token")).status).toBe(403);
    expect((await appWith().request("/api/content/publish", { method: "POST" })).status).toBe(401);
    expect(world.deployHooks).toEqual([]);
  });
});

describe("published consultations", () => {
  const order = (app: ReturnType<typeof appWith>, service: string) =>
    app.request("/api/bookings/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service,
        startsAt: "2026-11-03T04:30:00.000Z",
        locale: "en",
        contact: { name: "Asha Patil", email: "asha@example.com", phone: "+919876543210" },
        details: { question: "Will I move abroad?" },
      }),
    });

  it("are charged at the published price; drafts don't count", async () => {
    world.tables.site_content!.push({
      key: "services",
      draft: { items: { "prasna-analysis": { priceInr: 2500 } } },
      published: { items: { "prasna-analysis": { priceInr: 1799 } } },
    });
    const created = (await (await order(appWith(), "prasna-analysis")).json()) as CreateOrderResponse;
    expect(created.amountPaise).toBe(179_900);
    expect(world.razorpay.at(-1)?.body.amount).toBe(179_900);
  });

  it("can't be booked once hidden", async () => {
    world.tables.site_content!.push({ key: "services", draft: {}, published: { items: { "prasna-analysis": { hidden: true } } } });
    const app = appWith();
    expect((await app.request("/api/bookings/availability?service=prasna-analysis")).status).toBe(404);
    expect((await order(app, "prasna-analysis")).status).toBe(404);
    expect(((await (await app.request("/api/bookings/availability?service=career-consultation")).json()) as AvailabilityResponse).days.length).toBeGreaterThan(0);
  });

  it("include new ones, with the published length", async () => {
    world.tables.site_content!.push({
      key: "services",
      draft: {},
      published: { items: { "numerology-reading": { priceInr: 999, durationMinutes: 40, categories: ["life"], icon: "scroll", asks: "question" } } },
    });
    const created = (await (await order(appWith(), "numerology-reading")).json()) as CreateOrderResponse;
    expect(created.amountPaise).toBe(99_900);
    const booking = world.tables.bookings!.find((row) => row.id === created.bookingId)!;
    expect(Date.parse(String(booking.ends_at)) - Date.parse(String(booking.starts_at))).toBe(40 * 60_000);
  });

  it("go by their published names in emails", async () => {
    world.tables.site_content!.push({ key: "services:en", draft: {}, published: { items: { "prasna-analysis": { name: "Prashna Kundli" } } } });
    const app = appWith();
    const created = (await (await order(app, "prasna-analysis")).json()) as CreateOrderResponse;
    const signature = await hmacHex("razorpay-secret", `${created.checkout.orderId}|pay_TESTPAY01`);
    await app.request("/api/bookings/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: created.bookingId,
        result: { razorpay_order_id: created.checkout.orderId, razorpay_payment_id: "pay_TESTPAY01", razorpay_signature: signature },
      }),
    });
    expect(world.emails[0]?.html).toContain("Prashna Kundli");
  });
});
