import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261102100000_push_subscriptions.sql`: devices that turned the app's
 * notifications on. Only the backend reads or writes them (their keys let
 * anyone message the device), so nobody on the website can, not even owners.
 */
describe("push subscriptions", () => {
  let t: TestDatabase;
  let owner: string;

  const row = (endpoint: string) => [owner, endpoint, "B".repeat(87), "a".repeat(22)];
  const insert = "insert into public.push_subscriptions (user_id, email, endpoint, p256dh, auth) values ($1, 'siddhesh@example.com', $2, $3, $4)";

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await t.createUser("siddhesh@example.com");
    await t.asOwner();
    await t.db.query("insert into public.admin_emails (email, is_owner) values ('siddhesh@example.com', true)");
  }, 60_000);
  afterAll(async () => {
    await t.db.close();
  });

  it("holds one row per device, with https endpoints only", async () => {
    await t.asOwner();
    await t.db.query(insert, row("https://fcm.googleapis.com/fcm/send/abc"));
    await expect(t.db.query(insert, row("https://fcm.googleapis.com/fcm/send/abc"))).rejects.toThrow(/unique/);
    await expect(t.db.query(insert, row("http://push.example/x"))).rejects.toThrow(/check constraint/);
  });

  it("is closed to everyone on the website", async () => {
    await t.asUser(owner);
    await expect(t.db.query("select * from public.push_subscriptions")).rejects.toThrow(/permission denied/);
    await expect(t.db.query(insert, row("https://push.example/mine"))).rejects.toThrow(/permission denied/);
    await t.asAnon();
    await expect(t.db.query("select * from public.push_subscriptions")).rejects.toThrow(/permission denied/);
  });
});
