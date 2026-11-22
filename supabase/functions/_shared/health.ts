import type { DeepHealthResponse } from "../../../src/types/api.ts";
import type { BackendEnv } from "./env.ts";
import type { Fetch } from "./http.ts";
import { createDb } from "./supabase.ts";

/** The heartbeat the booking sweep writes when it finishes (`job_heartbeats.name`). */
export const SWEEP_HEARTBEAT = "booking-sweep";

/** The sweep runs every 5 minutes: three missed runs in a row is "late". */
export const SWEEP_LATE_MS = 15 * 60_000;

/**
 * `GET /api/health/deep`, for outside monitoring (UptimeRobot, docs/deployment/SKILL.md → Monitoring):
 * the database answers and the 5-minute sweep is still running. 200 when all is well, 503 otherwise,
 * so a plain HTTP monitor alerts on it. A sweep that has never written its heartbeat (a project
 * without pg_cron, like test) counts as fine: only one that stopped is a problem.
 */
export const deepHealth = async (env: BackendEnv, fetcher: Fetch, now: () => number): Promise<DeepHealthResponse> => {
  const time = new Date(now()).toISOString();
  if (!env.supabaseUrl || !env.supabaseSecretKey) {
    return { ok: false, service: "vidhilikhit-api", time, checks: { database: "not_configured", sweep: "unknown" }, sweepRanAt: null };
  }
  const db = createDb(env, fetcher);
  const rows = await db.select<{ ran_at: string }>(`job_heartbeats?select=ran_at&name=eq.${SWEEP_HEARTBEAT}`).catch((error: unknown) => {
    console.error("deep health: database not readable", error);
    return null;
  });
  if (!rows) return { ok: false, service: "vidhilikhit-api", time, checks: { database: "down", sweep: "unknown" }, sweepRanAt: null };

  const sweepRanAt = rows[0]?.ran_at ?? null;
  const sweep = sweepRanAt === null ? "not_started" : now() - Date.parse(sweepRanAt) > SWEEP_LATE_MS ? "late" : "ok";
  return { ok: sweep !== "late", service: "vidhilikhit-api", time, checks: { database: "ok", sweep }, sweepRanAt };
};
