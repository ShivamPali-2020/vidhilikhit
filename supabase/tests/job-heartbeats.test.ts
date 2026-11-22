import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261123090000_job_heartbeats.sql`: when each scheduled job last finished,
 * written and read by the backend only (`GET /api/health/deep`).
 */
describe("job heartbeats", () => {
  let t: TestDatabase;
  let owner: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("holds one row per job, replaced on each run", async () => {
    await t.asOwner();
    const upsert = "insert into public.job_heartbeats (name, ran_at) values ('booking-sweep', $1) on conflict (name) do update set ran_at = excluded.ran_at";
    await t.db.query(upsert, ["2026-11-23T02:30:00Z"]);
    await t.db.query(upsert, ["2026-11-23T02:35:00Z"]);
    const { rows } = await t.db.query<{ name: string; ran_at: Date }>("select name, ran_at from public.job_heartbeats");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.ran_at.toISOString()).toBe("2026-11-23T02:35:00.000Z");
    await expect(t.db.query("insert into public.job_heartbeats (name) values ('Not A Name')")).rejects.toThrow(/check constraint/);
  });

  it("is closed to everyone on the website, owners too", async () => {
    await t.asUser(owner);
    await expect(t.db.query("select * from public.job_heartbeats")).rejects.toThrow(/permission denied/);
    await expect(t.db.query("insert into public.job_heartbeats (name) values ('x')")).rejects.toThrow(/permission denied/);
    await t.asAnon();
    await expect(t.db.query("select * from public.job_heartbeats")).rejects.toThrow(/permission denied/);
  });
});
