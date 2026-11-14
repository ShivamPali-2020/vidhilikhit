import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261112090000_booking_questions.sql`: a single consultation's booking
 * keeps its extra questions as they were, readable by the team and the
 * booking's own client, and only as a list.
 */
describe("a booking's extra questions", () => {
  let t: TestDatabase;
  let team: string;
  let client: string;
  let stranger: string;

  const questions = [{ id: "goal", type: "text", label: { en: "Your main goal" }, required: true }];

  beforeAll(async () => {
    t = await createTestDatabase();
    await t.createUser("siddhesh@example.com");
    team = await t.createUser("helper@example.com");
    client = await t.createUser("asha@example.com");
    stranger = await t.createUser("ravi@example.com");
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true), ('helper@example.com', false)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("are kept with the booking, for the team and the client to read", async () => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.bookings (user_id, service_slug, starts_at, ends_at, contact_name, contact_email, status, amount_paise, details, questions)
       values ($1, 'career-consultation', now() + interval '3 days', now() + interval '3 days 25 minutes', 'Asha', 'asha@example.com',
               'awaiting_approval', 329900, '{"answers":{"goal":"A new job"}}', $2)
       returning id`,
      [client, JSON.stringify(questions)],
    );
    const id = rows[0]!.id;

    await t.asUser(team);
    expect((await t.db.query<{ questions: unknown }>("select questions from public.bookings where id = $1", [id])).rows[0]!.questions).toEqual(questions);
    await t.asUser(client);
    expect((await t.db.query<{ questions: unknown }>("select questions from public.bookings where id = $1", [id])).rows[0]!.questions).toEqual(questions);
    await t.asUser(stranger);
    expect((await t.db.query("select questions from public.bookings where id = $1", [id])).rows).toHaveLength(0);
  });

  it("must be a list", async () => {
    await t.asOwner();
    await expect(
      t.db.query(
        `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, amount_paise, questions)
         values ('career-consultation', now() + interval '4 days', now() + interval '4 days 25 minutes', 'Asha', 'asha@example.com', 100, '{"id":"goal"}')`,
      ),
    ).rejects.toThrow(/check constraint/);
  });
});
