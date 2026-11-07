import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261108090000_combos.sql`: a combo booking keeps its form and how many
 * consultations it covered, readable by the team and the booking's client;
 * offers say whether they're for single consultations, combos or both.
 */
describe("combos", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;

  const form = { consultations: 3, form: [{ id: "dob", type: "date", label: { en: "Date of birth" }, required: true }] };

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('helper@example.com', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("keeps a combo booking's form, for the team and the client to read", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, contact_name, contact_email, status, amount_paise, details, combo)
       values ($1, 'family-pack', now() + interval '3 days', now() + interval '3 days 75 minutes', 'Asha', 'asha@example.com',
               'awaiting_approval', 999900, '{"answers":{"dob":"1990-05-12"}}', $2)
       returning id`,
      [client, JSON.stringify(form)],
    );
    const id = rows[0]!.id;

    await t.asUser(team);
    expect((await t.db.query<{ combo: unknown }>("select combo from public.bookings where id = $1", [id])).rows[0]!.combo).toEqual(form);
    await t.asUser(client);
    expect((await t.db.query<{ combo: unknown }>("select combo from public.bookings where id = $1", [id])).rows[0]!.combo).toEqual(form);
  });

  it("refuses a combo without a form list", async () => {
    await t.asOwner();
    await expect(
      t.db.query(
        `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, combo)
         values ('family-pack', now() + interval '4 days', now() + interval '4 days 1 hour', 'Asha', 'asha@example.com', 100, '{"consultations":2}')`,
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("lets owners say who an offer is for, and nobody else", async () => {
    await t.asUser(owner);
    const { rows } = await t.db.query<{ id: string; applies_to: string }>("insert into public.offers (name, percent) values ('Combo week', 10) returning id, applies_to");
    expect(rows[0]!.applies_to).toBe("all");
    await t.db.query("update public.offers set applies_to = 'combos' where id = $1", [rows[0]!.id]);
    await expect(t.db.query("update public.offers set applies_to = 'some' where id = $1", [rows[0]!.id])).rejects.toThrow(/check constraint/);

    await t.asUser(team);
    expect((await t.db.query("update public.offers set applies_to = 'singles' returning id")).rows).toEqual([]);
  });
});
