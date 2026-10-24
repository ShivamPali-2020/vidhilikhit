import { describe, expect, it } from "vitest";
import type { ApiErrorBody, HealthResponse } from "../../../src/types/api.ts";
import { createApp } from "./app.ts";
import { readEnv } from "./env.ts";

// Runs the real backend app in Node — if anything Deno-only slips into
// `_shared/`, these tests fail. That's what keeps the backend portable.
const SITE = "https://vidhilikhit.shivampali.workers.dev";
const app = createApp(readEnv({ ALLOWED_ORIGINS: `${SITE}, http://localhost:3000` }, "node"));

describe("backend app (running in Node)", () => {
  it("answers GET /api/health", async () => {
    const response = await app.request("/api/health");
    expect(response.status).toBe(200);
    const body = (await response.json()) as HealthResponse;
    expect(body).toMatchObject({ ok: true, service: "vidhilikhit-api", runtime: "node" });
    expect(Number.isNaN(Date.parse(body.time))).toBe(false);
  });

  it("allows the website's origin and refuses others", async () => {
    const allowed = await app.request("/api/health", { headers: { Origin: SITE } });
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(SITE);

    const refused = await app.request("/api/health", { headers: { Origin: "https://evil.example" } });
    expect(refused.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("returns the standard error body for unknown routes", async () => {
    const response = await app.request("/api/nope");
    expect(response.status).toBe(404);
    const body = (await response.json()) as ApiErrorBody;
    expect(body).toMatchObject({ ok: false, error: { code: "not_found" } });
  });
});
