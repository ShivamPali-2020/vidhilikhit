import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { refOf } from "../../src/lib/insights/journey";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20270105090000_website_codes.sql`: website codes have 6 characters (about
 * a billion, so visitors kept at the same time almost never share one), the
 * same in SQL as on the website, and a 4-character code sent before still
 * finds its visitor.
 */

let t: TestDatabase;

const NEW = "7a3c9e10-1b2c-4d5e-8f90-123456789abc";
const OLD = "7a3c9e10-ffff-4d5e-8f90-000000000001";

const addVisit = async (visitor: string, ref: string, whatsapp: boolean) => {
  await t.asOwner();
  await t.db.query(
    `insert into public.site_visits (id, visitor, ref, day, started_at, last_at, source, landing, steps)
     values (gen_random_uuid(), $1, $2, public.ist_today(), now() - interval '10 minutes', now() - interval '5 minutes', 'instagram', '/en/', $3)`,
    [visitor, ref, whatsapp ? 512 : 0],
  );
};

/** `visit_by_ref()` as the backend calls it. */
const lookUp = async (code: string) => {
  await t.asOwner();
  const { rows } = await t.db.query<{ out: { visitor: string; ref: string } | null }>("select public.visit_by_ref($1) as out", [code]);
  return rows[0]!.out;
};

beforeAll(async () => {
  t = await createTestDatabase();
});

describe("website codes", () => {
  it("are made the same way in the database as on the website", async () => {
    const visitors = [NEW, "00000000-0000-4000-8000-000000000000", "ffffffff-0000-4000-8000-000000000000", ...Array.from({ length: 40 }, () => randomUUID())];
    await t.asOwner();
    for (const visitor of visitors) {
      const { rows } = await t.db.query<{ code: string }>("select public.website_code($1) as code", [visitor]);
      expect(rows[0]!.code).toBe(refOf(visitor));
    }
    expect(refOf(NEW)).toBe("VL-F8Y9W4");
  });

  it("take 6 characters, or 4 for a visit kept before", async () => {
    await addVisit(NEW, "VL-F8Y9W4", false);
    await addVisit(OLD, "VL-F8Y9", true);
    await t.asOwner();
    await expect(t.db.query("update public.site_visits set ref = 'VL-F8Y9W' where visitor = $1", [NEW])).rejects.toThrow(/site_visits_ref_check/);
  });

  it("find their visitor by the whole code, and by an older 4-character one", async () => {
    expect((await lookUp("vl-f8y9w4 "))?.visitor).toBe(NEW);
    // The old code is the start of today's: the visit that tapped WhatsApp comes first, as before.
    expect((await lookUp("VL-F8Y9"))?.visitor).toBe(OLD);
    expect(await lookUp("VL-F8Y9W5")).toBeNull();
    expect(await lookUp("VL-ZZZZ")).toBeNull();
  });

  it("are looked up for the team's New booking in both lengths", async () => {
    const owner = await t.createUser("siddhesh@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, name, is_owner) values ('siddhesh@example.com', 'Siddhesh', true)");
    await t.asUser(owner);
    const ref = async (code: string) => (await t.db.query<{ out: { visitor: string } | null }>("select public.website_ref($1) as out", [code])).rows[0]!.out;
    expect((await ref("VL-F8Y9W4"))?.visitor).toBe(NEW);
    expect((await ref("vl-f8y9"))?.visitor).toBe(OLD);
    expect(await ref("VL-F8Y9W")).toBeNull();
  });
});
