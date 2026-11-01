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

    it("record when the client was told, by the backend only", async () => {
      await t.asUser(owner);
      await expect(t.db.query("select public.mark_session_notes_shared($1)", [ashaBooking])).rejects.toThrow(/permission denied/);
      await t.asOwner();
      await t.db.query("select public.mark_session_notes_shared($1)", [ashaBooking]);
      expect((await t.db.query<{ shared: boolean }>("select shared_at is not null as shared from public.session_notes where booking_id = $1", [ashaBooking])).rows[0]?.shared).toBe(true);
    });
  });

  describe("session files", () => {
    it("live in a private bucket", async () => {
      await t.asOwner();
      expect((await t.db.query("select public, file_size_limit::int as size from storage.buckets where id = 'session-files'")).rows).toEqual([{ public: false, size: 10485760 }]);
    });

    it("are uploaded by admins and read by the booking's own client only", async () => {
      await t.asUser(owner);
      await t.db.query("insert into storage.objects (bucket_id, name) values ('session-files', $1), ('session-files', $2)", [
        `${ashaBooking}/remedies.pdf`,
        `${raviBooking}/chart.png`,
      ]);
      await t.asUser(asha);
      expect((await t.db.query<{ name: string }>("select name from storage.objects")).rows.map((row) => row.name)).toEqual([`${ashaBooking}/remedies.pdf`]);
      await expect(t.db.query("insert into storage.objects (bucket_id, name) values ('session-files', $1)", [`${ashaBooking}/mine.pdf`])).rejects.toThrow(
        /row-level security/,
      );
      await t.db.query("delete from storage.objects");
      await t.asUser(ravi);
      expect(await count("select 1 from storage.objects")).toBe(1);
      await t.asAnon();
      expect(await count("select 1 from storage.objects")).toBe(0);
      await t.asOwner();
      expect(await count("select 1 from storage.objects")).toBe(2);
    });

    it("can't be reached through an odd folder name", async () => {
      await t.asOwner();
      await t.db.query("insert into storage.objects (bucket_id, name) values ('session-files', 'not-a-booking/file.pdf')");
      await t.asUser(asha);
      expect(await count("select 1 from storage.objects where name like 'not-a-booking/%'")).toBe(0);
    });
  });
});
