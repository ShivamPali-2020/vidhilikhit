import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261031200000_reviews.sql`: clients send reviews that wait for approval,
 * admins manage them, and only approved ones (without private details) are
 * public.
 */
describe("reviews", () => {
  let t: TestDatabase;
  let owner: string;
  let client: string;

  const count = async (sql: string, params: unknown[] = []) =>
    Number((await t.db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]?.n);

  const submit = (values: Partial<{ name: string; text: string; lang: string; service: string; place: string; email: string; reference: string; consent: boolean }> = {}) =>
    t.db.query<{ ok: boolean }>("select public.submit_review($1, $2, $3, $4, $5, $6, $7, $8) as ok", [
      values.name ?? "Asha P.",
      values.text ?? "Siddhesh explained my chart with patience and gave simple remedies.",
      values.lang ?? "en",
      values.service ?? null,
      values.place ?? null,
      values.email ?? null,
      values.reference ?? null,
      values.consent ?? true,
    ]);

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    client = await t.createUser("client@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("are sent by anyone and wait, private details kept private", async () => {
    await t.asAnon();
    expect((await submit({ email: " Asha@Example.com ", place: " Pusad " })).rows[0]?.ok).toBe(true);
    expect(await count("select * from public.approved_reviews()")).toBe(0);
    await expect(t.db.query("select 1 from public.reviews")).rejects.toThrow(/permission denied/);
    await t.asOwner();
    const { rows } = await t.db.query("select status, source, email, place, lang, booking_id from public.reviews");
    expect(rows).toEqual([{ status: "pending", source: "client", email: "asha@example.com", place: "Pusad", lang: "en", booking_id: null }]);
  });

  it("need the client's consent and real words", async () => {
    await t.asAnon();
    await expect(submit({ consent: false, text: "Without consent this must not be saved." })).rejects.toThrow(/consent/);
    await expect(submit({ text: "Too short" })).rejects.toThrow(/check constraint/);
    await expect(submit({ name: " ", text: "A name is needed for every review here." })).rejects.toThrow(/check constraint/);
  });

  it("ignore the same words sent twice in a day", async () => {
    await t.asAnon();
    await submit();
    await t.asOwner();
    expect(await count("select 1 from public.reviews")).toBe(1);
  });

  it("link to a real booking by its reference, taking its consultation", async () => {
    const booking = await t.createBooking("client@example.com", client);
    await t.asOwner();
    await t.db.query("update public.bookings set status = 'completed' where id = $1", [booking]);
    const { rows } = await t.db.query<{ reference: string }>("select reference from public.bookings where id = $1", [booking]);
    await t.asAnon();
    await submit({ text: "The session gave me clarity about my career at last.", reference: ` ${rows[0]!.reference.toLowerCase()} ` });
    await submit({ text: "Someone guessing a reference gets no link at all.", reference: "VL-NOPE00" });
    await t.asOwner();
    const linked = await t.db.query("select booking_id, service_slug from public.reviews where text like 'The session%'");
    expect(linked.rows).toEqual([{ booking_id: booking, service_slug: "match-making" }]);
    expect((await t.db.query("select booking_id from public.reviews where text like 'Someone%'")).rows).toEqual([{ booking_id: null }]);
  });

  it("are approved, ordered and highlighted by admins; only approved ones are public, without email", async () => {
    await t.asUser(owner);
    await t.db.query("update public.reviews set status = 'approved', highlights = array['clarity about my career', 'The session'], position = 1 where text like 'The session%'");
    await t.db.query("update public.reviews set status = 'approved' where text like 'Siddhesh explained%'");
    const approved = await t.db.query<{ approved_at: Date | null; updated_by: string }>("select approved_at, updated_by from public.reviews where status = 'approved'");
    expect(approved.rows.every((row) => row.approved_at !== null && row.updated_by === owner)).toBe(true);
    await t.asAnon();
    const { rows } = await t.db.query("select name, highlights, booked from public.approved_reviews()");
    expect(rows).toEqual([
      { name: "Asha P.", highlights: ["clarity about my career", "The session"], booked: true },
      { name: "Asha P.", highlights: [], booked: false },
    ]);
  });

  it("cap a review to six highlights", async () => {
    await t.asUser(owner);
    await expect(
      t.db.query("update public.reviews set highlights = array['a', 'b', 'c', 'd', 'e', 'f', 'g'] where text like 'Siddhesh explained%'"),
    ).rejects.toThrow(/check constraint/);
  });

  it("can be added by admins only as reviews sent another way, never as client submissions", async () => {
    await t.asUser(owner);
    await t.db.query("insert into public.reviews (name, text, lang, source, status) values ('Ravi D.', 'He sent this review on WhatsApp and agreed to share it.', 'mr', 'added', 'approved')");
    await expect(
      t.db.query("insert into public.reviews (name, text, source) values ('Fake', 'Pretending a client sent this through the page.', 'client')"),
    ).rejects.toThrow(/row-level security/);
    await expect(t.db.query("update public.reviews set source = 'client'")).rejects.toThrow(/permission denied/);
    await t.asUser(client);
    expect(await count("select 1 from public.reviews")).toBe(0);
    await t.db.query("update public.reviews set status = 'approved'");
    await t.asOwner();
    expect(await count("select 1 from public.reviews where text like 'Someone%' and status = 'pending'")).toBe(1);
  });

  it("stop taking new ones while 300 wait", async () => {
    await t.asOwner();
    await t.db.query(
      "insert into public.reviews (name, text, status, source) select 'Flood', 'Flood review number ' || n, 'pending', 'client' from generate_series(1, 300) n",
    );
    await t.asAnon();
    await expect(submit({ text: "One more real review that has to wait for space." })).rejects.toThrow(/too many/);
  });
});
