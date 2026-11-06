import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "./harness";

/**
 * `20261107090000_offers.sql`: owners write offers; nobody else sees them.
 * A booking keeps its price, its offer and what a gateway's own offer took
 * off; an offer's limits hold as bookings are made.
 */
describe("offers", () => {
  let t: TestDatabase;
  let owner: string;
  let team: string;
  let client: string;
  let hour = 0;

  /** A booking made with an offer, the way the backend makes one (the secret key). */
  const book = async (offerId: string, email: string, status = "awaiting_approval") => {
    await t.asOwner();
    hour += 1;
    const { rows } = await t.db.query<{ id: string }>(
      `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, status, hold_expires_at,
                                    list_price_paise, offer_id, offer_label, offer_discount_paise, amount_paise)
       values ('career-consultation', now() + make_interval(days => 3, hours => $3), now() + make_interval(days => 3, hours => $3, mins => 25),
               'Asha', $1, $2::public.booking_status, now() + interval '10 minutes', 329900, $4, 'Diwali offer', 50000, 279900)
       returning id`,
      [email, status, hour, offerId],
    );
    return rows[0]!.id;
  };

  const offer = async (values: string) => {
    await t.asOwner();
    const { rows } = await t.db.query<{ id: string }>(`insert into public.offers ${values} returning id`);
    return rows[0]!.id;
  };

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

  it("are the owners' alone to see and write", async () => {
    await t.asUser(owner);
    const { rows } = await t.db.query<{ id: string; created_by: string }>(
      "insert into public.offers (name, kind, code, percent) values ('Diwali offer', 'code', 'DIWALI', 10) returning id, created_by",
    );
    expect(rows[0]!.created_by).toBe(owner);
    await t.db.query("update public.offers set paused = true where id = $1", [rows[0]!.id]);
    await expect(t.db.query("update public.offers set created_by = null")).rejects.toThrow(/permission denied/);

    await t.asUser(team);
    expect((await t.db.query("select id from public.offers")).rows).toEqual([]);
    await expect(t.db.query("insert into public.offers (name, percent) values ('Mine', 50)")).rejects.toThrow(/row-level security/);
    await t.asUser(client);
    expect((await t.db.query("select id from public.offers")).rows).toEqual([]);
    await t.asAnon();
    await expect(t.db.query("select id from public.offers")).rejects.toThrow(/permission denied/);
  });

  it("keeps an offer's rules whole", async () => {
    await t.asOwner();
    const bad = [
      "(name, kind, percent) values ('No code', 'code', 10)",
      "(name, kind, code, percent) values ('Lowercase', 'code', 'diwali', 10)",
      "(name, code, percent) values ('A sale with a code', 'SALE10', 10)",
      "(name, percent, flat_paise) values ('Both', 10, 50000)",
      "(name, discount_type, flat_paise, max_discount_paise) values ('Capped flat', 'flat', 50000, 10000)",
      "(name, percent) values ('Too much', 101)",
      "(name, percent, audience, banner) values ('Banner for a few', 10, 'loyal', true)",
      "(name, percent, starts_at, ends_at) values ('Backwards', 10, now(), now() - interval '1 day')",
      "(name, percent) values (' Padded ', 10)",
    ];
    for (const values of bad) await expect(t.db.query(`insert into public.offers ${values}`)).rejects.toThrow(/check constraint/);

    const first = await offer("(name, kind, code, flat_paise, discount_type) values ('Family', 'code', 'FAMILY', 50000, 'flat')");
    await expect(t.db.query("insert into public.offers (name, kind, code, percent) values ('Again', 'code', 'FAMILY', 5)")).rejects.toThrow(/duplicate key/);
    await t.db.query("update public.offers set archived_at = now() where id = $1", [first]);
    await t.db.query("insert into public.offers (name, kind, code, percent) values ('Family 2027', 'code', 'FAMILY', 5)");
  });

  it("holds its limits as bookings are made, and gets uses back from declined ones", async () => {
    const limited = await offer("(name, percent, max_uses, per_client) values ('First two', 15, 2, 1)");
    const first = await book(limited, "asha@example.com");
    await expect(book(limited, "asha@example.com")).rejects.toThrow(/offer_already_used/);
    await book(limited, "ravi@example.com", "held");
    await expect(book(limited, "meera@example.com")).rejects.toThrow(/offer_used_up/);

    // Declining Asha's request gives its use back.
    await t.db.query("select * from public.move_booking($1, array['awaiting_approval']::public.booking_status[], 'declined', 'declined')", [first]);
    await book(limited, "meera@example.com");

    const paused = await offer("(name, percent, paused) values ('Paused', 10, true)");
    await expect(book(paused, "asha@example.com")).rejects.toThrow(/offer_not_live/);
    const later = await offer("(name, percent, starts_at) values ('Next week', 10, now() + interval '7 days')");
    await expect(book(later, "asha@example.com")).rejects.toThrow(/offer_not_live/);
  });

  it("keeps a booking's price adding up, and records what a gateway's offer took off", async () => {
    const sale = await offer("(name, percent) values ('Diwali offer', 15)");
    await t.asOwner();
    await expect(
      t.db.query(
        `insert into public.bookings (service_slug, starts_at, ends_at, contact_name, contact_email, list_price_paise, offer_discount_paise, amount_paise)
         values ('career-consultation', now() + interval '9 days', now() + interval '9 days 25 minutes', 'Asha', 'asha@example.com', 329900, 50000, 329900)`,
      ),
    ).rejects.toThrow(/bookings_price_adds_up/);

    const id = await book(sale, "kiran@example.com", "held");
    const { rows } = await t.db.query<{ amount_paise: number; gateway_discount_paise: number; gateway_offer: string }>(
      `select amount_paise, gateway_discount_paise, gateway_offer
         from public.move_booking($1, array['held']::public.booking_status[], 'awaiting_approval', 'payment_received', 'cf_1',
                                  '{"amount_paise": 254900, "gateway_discount_paise": 25000, "gateway_offer": "Bank offer"}'::jsonb)`,
      [id],
    );
    expect(rows).toEqual([{ amount_paise: 254900, gateway_discount_paise: 25000, gateway_offer: "Bank offer" }]);

    await t.asOwner();
    const { rows: payment } = await t.db.query<{ id: string }>(
      "insert into public.payments (booking_id, provider, provider_order_id, amount_paise, order_paise) values ($1, 'cashfree', 'VL-1-abc', 254900, 279900) returning id",
      [id],
    );
    expect(payment).toHaveLength(1);
    await expect(t.db.query("update public.payments set order_paise = 100 where booking_id = $1", [id])).rejects.toThrow(/payments_order_covers_charge/);
  });

  it("shows the team which offer a booking used, never what it cost", async () => {
    const sale = await offer("(name, percent) values ('Team view', 10)");
    const id = await book(sale, "nisha@example.com");
    await t.asUser(team);
    expect((await t.db.query("select offer_label from public.bookings where id = $1", [id])).rows).toEqual([{ offer_label: "Diwali offer" }]);
    await expect(t.db.query("select list_price_paise from public.bookings where id = $1", [id])).rejects.toThrow(/permission denied/);
    expect((await t.db.query("select id from public.booking_amounts($1::uuid[])", [[id]])).rows).toEqual([]);

    await t.asUser(owner);
    expect((await t.db.query("select amount_paise, list_price_paise, offer_discount_paise, gateway_discount_paise from public.booking_amounts($1::uuid[])", [[id]])).rows).toEqual([
      { amount_paise: 279900, list_price_paise: 329900, offer_discount_paise: 50000, gateway_discount_paise: 0 },
    ]);
  });

  it("keeps each offer's details for owners (20261107100000_offer_details.sql), never the team", async () => {
    const sale = await offer("(name, percent) values ('Details', 20)");
    const id = await book(sale, "detail@example.com", "held");
    await t.asOwner();
    await t.db.query(
      `update public.bookings set offer_details = '{"name": "Details", "kind": "sale", "code": null, "audience": "all", "discount": {"type": "percent", "percent": 20, "maxDiscountPaise": null}, "discountPaise": 50000}' where id = $1`,
      [id],
    );
    const gateway = { provider: "cashfree", id: "cb-77", code: "HDFCCB", title: "HDFC cashback", description: null, type: "CASHBACK", discountPaise: 0, cashbackPaise: 15000 };
    await t.db.query(
      "select id from public.move_booking($1, array['held']::public.booking_status[], 'awaiting_approval', 'payment_received', 'cf_2', jsonb_build_object('gateway_offer', 'HDFC cashback', 'gateway_offer_details', $2::jsonb))",
      [id, JSON.stringify(gateway)],
    );
    await expect(t.db.query("update public.bookings set gateway_offer_details = '[1]' where id = $1", [id])).rejects.toThrow(/gateway_offer_details/);

    await t.asUser(owner);
    const { rows } = await t.db.query<{ offer_details: { name: string }; gateway_offer_details: unknown }>(
      "select offer_details, gateway_offer_details from public.booking_amounts($1::uuid[])",
      [[id]],
    );
    expect(rows[0]!.offer_details.name).toBe("Details");
    expect(rows[0]!.gateway_offer_details).toEqual(gateway);

    await t.asUser(team);
    expect((await t.db.query("select gateway_offer from public.bookings where id = $1", [id])).rows).toEqual([{ gateway_offer: "HDFC cashback" }]);
    await expect(t.db.query("select offer_details from public.bookings where id = $1", [id])).rejects.toThrow(/permission denied/);
    await expect(t.db.query("select gateway_offer_details from public.bookings where id = $1", [id])).rejects.toThrow(/permission denied/);
  });

  it("lets owners remove an offer nobody used; a used one stays (archived)", async () => {
    const unused = await offer("(name, percent) values ('Never used', 10)");
    const used = await offer("(name, percent) values ('Used', 10)");
    await book(used, "used@example.com");
    await t.asUser(owner);
    expect((await t.db.query("delete from public.offers where id in ($1, $2) returning name", [unused, used])).rows).toEqual([{ name: "Never used" }]);
  });
});
