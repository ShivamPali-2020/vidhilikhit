import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/** `20270110090000_rate_limits.sql`: calls counted per key, refused past the limit, counted afresh later, and backend only. */
describe("rate limits", () => {
  let t: TestDatabase;
  let owner: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  const take = async (keys: string[], limits: number[], seconds = keys.map(() => 60)) => {
    await t.asOwner();
    const { rows } = await t.db.query<{ wait: number }>("select public.take_rate_limit($1, $2, $3) as wait", [keys, limits, seconds]);
    return rows[0]!.wait;
  };

  it("lets calls through up to the limit, then says how long to wait", async () => {
    expect(await take(["a"], [2])).toBe(0);
    expect(await take(["a"], [2])).toBe(0);
    const wait = await take(["a"], [2]);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(60);
    expect(await take(["b"], [2])).toBe(0);
  });

  it("starts afresh once the time is over", async () => {
    await t.asOwner();
    await t.db.query("update public.rate_limits set resets_at = now() - interval '1 second' where key = 'a'");
    expect(await take(["a"], [2])).toBe(0);
    expect((await t.db.query("select hits from public.rate_limits where key = 'a'")).rows).toEqual([{ hits: 1 }]);
  });

  it("stops at the first key over its limit, so later keys aren't added", async () => {
    expect(await take(["address", "id-1"], [1, 5])).toBe(0);
    expect(await take(["address", "id-2"], [1, 5])).toBeGreaterThan(0);
    expect((await t.db.query("select key from public.rate_limits where key = 'id-2'")).rows).toEqual([]);
  });

  it("clears keys that ran out long ago", async () => {
    await t.asOwner();
    await t.db.query("update public.rate_limits set resets_at = now() - interval '1 hour' where key = 'b'");
    await take(["c"], [5]);
    expect((await t.db.query("select key from public.rate_limits where key = 'b'")).rows).toEqual([]);
  });

  it("refuses lists that don't match", async () => {
    await expect(take(["a", "b"], [1])).rejects.toThrow(/bad_rate_limit/);
    await expect(take([], [])).rejects.toThrow(/bad_rate_limit/);
  });

  it("can't be read or called from a browser", async () => {
    for (const become of [() => t.asAnon(), () => t.asUser(owner)]) {
      await become();
      await expect(t.db.query("select * from public.rate_limits")).rejects.toThrow(/permission denied/);
      await expect(t.db.query("select public.take_rate_limit(array['a'], array[1], array[60])")).rejects.toThrow(/permission denied/);
    }
  });
});
