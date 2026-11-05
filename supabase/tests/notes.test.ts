import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261031210000_notes.sql`: private team notes, session notes the client
 * reads on their own bookings, and session files in Storage.
 */
describe("notes", () => {
  let t: TestDatabase;
  let owner: string;
  let asha: string;
  let ravi: string;
  let ashaBooking: string;
  let raviBooking: string;

  const count = async (sql: string, params: unknown[] = []) =>
    Number((await t.db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)).rows[0]?.n);

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    asha = await t.createUser("asha@example.com");
    ravi = await t.createUser("ravi@example.com");
    ashaBooking = await t.createBooking("asha@example.com", asha);
    raviBooking = await t.createBooking("ravi@example.com", ravi);
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  describe("team notes", () => {
    it("are written and read by admins only, stamped with the writer", async () => {
      await t.asUser(owner);
      await t.db.query("insert into public.team_notes (client_email, body) values ('asha@example.com', 'Prefers evening sessions.')");
      await t.db.query("insert into public.team_notes (client_email, booking_id, body) values ('asha@example.com', $1, 'Asked about career change.')", [ashaBooking]);
      expect((await t.db.query("select updated_by from public.team_notes limit 1")).rows[0]).toEqual({ updated_by: owner });
      await t.asUser(asha);
      expect(await count("select 1 from public.team_notes")).toBe(0);
      await expect(t.db.query("insert into public.team_notes (client_email, body) values ('asha@example.com', 'x')")).rejects.toThrow(/row-level security/);
      await t.asAnon();
      await expect(t.db.query("select 1 from public.team_notes")).rejects.toThrow(/permission denied/);
    });

    it("go with their booking", async () => {
      await t.asOwner();
      await t.db.query("delete from public.bookings where id = $1", [ashaBooking]);
      expect(await count("select 1 from public.team_notes")).toBe(1);
      ashaBooking = await t.createBooking("asha@example.com", asha);
    });

    it("must say something", async () => {
      await t.asUser(owner);
      await expect(t.db.query("insert into public.team_notes (client_email, body) values ('asha@example.com', '   ')")).rejects.toThrow(/check constraint/);
    });
  });

  describe("session notes", () => {
    it("are written by admins and read by the booking's own client only", async () => {
      await t.asUser(owner);
      await t.db.query("insert into public.session_notes (booking_id, body) values ($1, 'Chant the Gayatri mantra 11 times each morning.')", [ashaBooking]);
      await t.db.query("insert into public.session_notes (booking_id, body) values ($1, 'Wear a pearl on Monday.')", [raviBooking]);
      await t.asUser(asha);
      expect((await t.db.query("select body from public.session_notes")).rows).toEqual([{ body: "Chant the Gayatri mantra 11 times each morning." }]);
      await t.db.query("update public.session_notes set body = 'Changed by the client'");
      await expect(t.db.query("update public.session_notes set shared_at = now()")).rejects.toThrow(/permission denied/);
      await t.asOwner();
      expect(await count("select 1 from public.session_notes where body = 'Changed by the client'")).toBe(0);
    });

    it("can't be upserted, which also writes the booking (so the dashboard updates the note, or inserts it)", async () => {
      await t.asUser(owner);
      await expect(
        t.db.query("insert into public.session_notes (booking_id, body) values ($1, 'New words') on conflict (booking_id) do update set booking_id = excluded.booking_id, body = excluded.body", [ashaBooking]),
      ).rejects.toThrow(/permission denied/);
      await t.db.query("update public.session_notes set body = 'Chant the Gayatri mantra 21 times each morning.' where booking_id = $1", [ashaBooking]);
      expect((await t.db.query("select body from public.session_notes where booking_id = $1", [ashaBooking])).rows).toEqual([{ body: "Chant the Gayatri mantra 21 times each morning." }]);
    });

    it("record when the client was emailed and the files sent with it, by the backend only", async () => {
      const files = [{ name: "remedies.pdf", size: 182044, sent_at: "2026-11-05T15:05:00Z" }];
      await t.asUser(owner);
      await expect(t.db.query("select public.mark_session_notes_shared($1, $2)", [ashaBooking, JSON.stringify(files)])).rejects.toThrow(/permission denied/);
      await expect(t.db.query("update public.session_notes set files = '[]'::jsonb where booking_id = $1", [ashaBooking])).rejects.toThrow(/permission denied/);
      await t.asOwner();
      expect((await t.db.query<{ list: unknown }>("select public.mark_session_notes_shared($1, $2) as list", [ashaBooking, JSON.stringify(files)])).rows[0]?.list).toEqual(files);
      // Emailed again without files: the time moves, the list stays.
      expect((await t.db.query<{ list: unknown }>("select public.mark_session_notes_shared($1) as list", [ashaBooking])).rows[0]?.list).toEqual(files);
      const more = [{ name: "chart.png", size: 5120, sent_at: "2026-11-06T09:00:00Z" }];
      expect((await t.db.query<{ list: unknown[] }>("select public.mark_session_notes_shared($1, $2) as list", [ashaBooking, JSON.stringify(more)])).rows[0]?.list).toEqual([...files, ...more]);
      expect((await t.db.query<{ shared: boolean }>("select shared_at is not null as shared from public.session_notes where booking_id = $1", [ashaBooking])).rows[0]?.shared).toBe(true);
      await t.asUser(asha);
      expect((await t.db.query<{ files: unknown[] }>("select files from public.session_notes")).rows[0]?.files).toHaveLength(2);
      await t.asUser(ravi);
      expect((await t.db.query("select files from public.session_notes where booking_id = $1", [ashaBooking])).rows).toEqual([]);
    });

    it("keep the files list a list", async () => {
      await t.asOwner();
      await expect(t.db.query("update public.session_notes set files = '{}'::jsonb where booking_id = $1", [ashaBooking])).rejects.toThrow(/check/);
    });
  });

  describe("session files", () => {
    it("aren't stored: nobody can put files in the old bucket or read from it", async () => {
      await t.asUser(owner);
      await expect(t.db.query("insert into storage.objects (bucket_id, name) values ('session-files', $1)", [`${ashaBooking}/remedies.pdf`])).rejects.toThrow(/row-level security/);
      await t.asOwner();
      await t.db.query("insert into storage.objects (bucket_id, name) values ('session-files', $1)", [`${ashaBooking}/left-from-before.pdf`]);
      await t.asUser(owner);
      expect(await count("select 1 from storage.objects where bucket_id = 'session-files'")).toBe(0);
      await t.asUser(asha);
      expect(await count("select 1 from storage.objects where bucket_id = 'session-files'")).toBe(0);
    });
  });
});
