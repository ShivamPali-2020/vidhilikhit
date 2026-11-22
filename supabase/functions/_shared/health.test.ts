import { beforeEach, describe, expect, it } from "vitest";
import type { DeepHealthResponse } from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { readEnv } from "./env.ts";
import type { Fetch } from "./http.ts";
import { createWorld, SUPABASE } from "./test-fakes.ts";

// `GET /api/health/deep`, watched by UptimeRobot (docs/deployment/SKILL.md → Monitoring).
const env = readEnv(
  {
    SUPABASE_URL: SUPABASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_test" }),
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_test" }),
    CRON_SECRET: "cron-secret",
    ALLOWED_ORIGINS: "https://vidhilikhit.example",
  },
  "node",
);
const MINUTE = 60_000;

let clock = Date.parse("2026-11-23T08:00:00+05:30");
let world: ReturnType<typeof createWorld>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  clock = Date.parse("2026-11-23T08:00:00+05:30");
  world = createWorld(() => clock);
  app = createApp(env, world.fetcher, () => clock);
});

const deep = async (on = app) => {
  const response = await on.request("/api/health/deep");
  return { status: response.status, cache: response.headers.get("Cache-Control"), body: (await response.json()) as DeepHealthResponse };
};
const sweep = () => app.request("/api/cron/sweep", { method: "POST", headers: { "x-cron-secret": "cron-secret" } });

describe("deep health (UptimeRobot)", () => {
  it("is healthy before the sweep has ever run (a project without pg_cron)", async () => {
    const { status, cache, body } = await deep();
    expect(status).toBe(200);
    expect(cache).toBe("no-store");
    expect(body).toMatchObject({ ok: true, service: "vidhilikhit-api", checks: { database: "ok", sweep: "not_started" }, sweepRanAt: null });
  });

  it("records each sweep, and turns 503 once the sweep is over 15 minutes late", async () => {
    expect((await sweep()).status).toBe(200);
    expect(world.tables.job_heartbeats).toEqual([{ name: "booking-sweep", ran_at: new Date(clock).toISOString() }]);
    expect((await deep()).body).toMatchObject({ ok: true, checks: { database: "ok", sweep: "ok" }, sweepRanAt: new Date(clock).toISOString() });

    clock += 15 * MINUTE;
    expect((await deep()).status).toBe(200); // three missed runs is still fine

    clock += MINUTE;
    const late = await deep();
    expect(late.status).toBe(503);
    expect(late.body).toMatchObject({ ok: false, checks: { database: "ok", sweep: "late" } });

    await sweep(); // the next run brings it back
    expect((await deep()).body).toMatchObject({ ok: true, checks: { sweep: "ok" } });
    expect(world.tables.job_heartbeats).toHaveLength(1);
  });

  it("answers 503 when the database can't be reached", async () => {
    const down: Fetch = (input, init) =>
      String(input instanceof Request ? input.url : input).startsWith(`${SUPABASE}/rest/`) ? Promise.reject(new Error("connection refused")) : world.fetcher(input, init);
    const { status, body } = await deep(createApp(env, down, () => clock));
    expect(status).toBe(503);
    expect(body).toMatchObject({ ok: false, checks: { database: "down", sweep: "unknown" }, sweepRanAt: null });
  });

  it("answers 503 when the backend has no database settings", async () => {
    const { status, body } = await deep(createApp(readEnv({ ALLOWED_ORIGINS: "https://vidhilikhit.example" }, "node")));
    expect(status).toBe(503);
    expect(body.checks).toEqual({ database: "not_configured", sweep: "unknown" });
  });
});
