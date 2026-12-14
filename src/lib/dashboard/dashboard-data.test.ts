import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A tiny stand-in for the Supabase client: every query on a table answers
 * with that table's rows (`maybeSingle()` the first one, or null), and every
 * database function with an empty list. Enough for `loadBooking`.
 */
const { tables } = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));

vi.mock("@/lib/supabase/client", () => {
  const query = (table: string) => {
    const result = () => ({ data: tables[table] ?? [], error: null });
    const builder: Record<string, unknown> = {
      maybeSingle: async () => ({ data: (tables[table] ?? [])[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve),
    };
    for (const method of ["select", "eq", "in", "lt", "gt", "or", "order", "limit"]) builder[method] = () => builder;
    return builder;
  };
  return { getSupabase: async () => ({ from: query, rpc: async () => ({ data: [], error: null }) }) };
});

import { loadBooking } from "./dashboard-data";

const creditRequest = {
  id: "b1",
  reference: "VL-1",
  user_id: "user-client",
  service_slug: "career-consultation",
  starts_at: "2026-11-03T04:30:00.000Z",
  ends_at: "2026-11-03T05:15:00.000Z",
  busy_until: "2026-11-03T05:30:00.000Z",
  status: "awaiting_approval",
  meet_url: null,
  confirm_by: "2026-11-02T04:30:00.000Z",
  created_at: "2026-11-01T04:30:00.000Z",
  locale: "en",
  contact_name: "Asha Patil",
  contact_email: "asha@example.com",
  contact_phone: "+919876543210",
  details: {},
  combo: null,
  questions: null,
  subscription_id: "s1",
  subscription_line: "career",
  plan_label: "Gold plan",
  made_by: null,
  paid_by: "subscription",
  hold_expires_at: null,
  offer_id: null,
  offer_label: null,
  gateway_offer: null,
  calendar_flag: null,
};

describe("loadBooking: a booking paid with a plan's credit", () => {
  beforeEach(() => {
    for (const key of Object.keys(tables)) delete tables[key];
    tables.bookings = [creditRequest];
  });

  it("says when the plan was cancelled since, so the booking's page can show it", async () => {
    tables.client_subscriptions = [{ status: "cancelled" }];
    const found = await loadBooking("b1");
    expect(found?.booking.plan).toEqual({ subscriptionId: "s1", lineId: "career", label: "Gold plan", cancelled: true });
  });

  it("isn't marked while the plan is still active", async () => {
    tables.client_subscriptions = [{ status: "active" }];
    expect((await loadBooking("b1"))?.booking.plan?.cancelled).toBe(false);
  });

  it("leaves a booking without a plan alone", async () => {
    tables.bookings = [{ ...creditRequest, subscription_id: null, subscription_line: null, plan_label: null, paid_by: "online" }];
    tables.client_subscriptions = [{ status: "cancelled" }];
    expect((await loadBooking("b1"))?.booking.plan).toBeNull();
  });
});
