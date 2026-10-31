import { birthFromJson } from "@/lib/account/birth-json";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountRole, BookingHistoryEntry, DashboardBooking, DashboardPayment, DashboardRefund, Json } from "@/types";

/**
 * What the dashboard reads, straight from Supabase in the browser. Row-level
 * security shows admins every client's bookings, payments, refunds and
 * history; anyone else sees only their own. Changes go through the backend
 * (`api.confirmBooking` and friends). Every function throws on an error.
 */

const COLUMNS =
  "id, reference, user_id, service_slug, starts_at, ends_at, busy_until, status, amount_paise, meet_url, confirm_by, created_at, locale, contact_name, contact_email, contact_phone, details";

type Row = {
  id: string;
  reference: string;
  user_id: string | null;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  busy_until: string;
  status: DashboardBooking["status"];
  amount_paise: number;
  meet_url: string | null;
  confirm_by: string | null;
  created_at: string;
  locale: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  details: Json;
};

const bookingFrom = (row: Row, payments: Map<string, DashboardPayment>): DashboardBooking => {
  const details = (row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {}) as Record<string, Json | undefined>;
  return {
    id: row.id,
    reference: row.reference,
    hasAccount: row.user_id !== null,
    serviceSlug: row.service_slug,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    busyUntil: row.busy_until,
    status: row.status,
    amountPaise: row.amount_paise,
    meetUrl: row.meet_url,
    confirmBy: row.confirm_by,
    createdAt: row.created_at,
    locale: row.locale,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    birth: birthFromJson(details.birth),
    partner: birthFromJson(details.partner),
    address: typeof details.address === "string" ? details.address : "",
    question: typeof details.question === "string" ? details.question : "",
    payment: payments.get(row.id) ?? null,
  };
};

const loadPayments = async (bookingIds: string[]): Promise<Map<string, DashboardPayment>> => {
  if (bookingIds.length === 0) return new Map();
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("payments")
    .select("booking_id, status, refunded_paise, razorpay_payment_id, method")
    .in("booking_id", bookingIds);
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [
      row.booking_id,
      { status: row.status, refundedPaise: row.refunded_paise, razorpayPaymentId: row.razorpay_payment_id, method: row.method },
    ]),
  );
};

const withPayments = async (rows: Row[]): Promise<DashboardBooking[]> => {
  const payments = await loadPayments(rows.map((row) => row.id));
  return rows.map((row) => bookingFrom(row, payments));
};

/** The signed-in person's role (`public.my_role()`): only owners and admins may use the dashboard. */
export const loadRole = async (): Promise<AccountRole> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("my_role");
  if (error) throw error;
  return data ?? "client";
};

/** The home page's desk: requests to confirm (soonest deadline first) and confirmed sessions to come. */
export const loadDesk = async (): Promise<{ requests: DashboardBooking[]; upcoming: DashboardBooking[] }> => {
  const supabase = await getSupabase();
  const [requests, upcoming] = await Promise.all([
    supabase.from("bookings").select(COLUMNS).eq("status", "awaiting_approval").order("confirm_by", { ascending: true }),
    supabase
      .from("bookings")
      .select(COLUMNS)
      .eq("status", "confirmed")
      .gte("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(200),
  ]);
  for (const result of [requests, upcoming]) if (result.error) throw result.error;
  const all = await withPayments([...(requests.data ?? []), ...(upcoming.data ?? [])]);
  return { requests: all.filter((item) => item.status === "awaiting_approval"), upcoming: all.filter((item) => item.status === "confirmed") };
};

/** Every booking that was paid for (unfinished payments left out), latest session first; one client's when `email` is given. */
export const loadBookings = async (options: { email?: string; limit?: number } = {}): Promise<DashboardBooking[]> => {
  const supabase = await getSupabase();
  let query = supabase.from("bookings").select(COLUMNS).not("status", "in", "(held,expired)");
  if (options.email) query = query.eq("contact_email", options.email.toLowerCase());
  const { data, error } = await query.order("starts_at", { ascending: false }).limit(options.limit ?? 500);
  if (error) throw error;
  return withPayments(data ?? []);
};

/** One booking with its history and refunds, plus the confirmed sessions it could clash with; null when it doesn't exist. */
export const loadBooking = async (
  id: string,
): Promise<{ booking: DashboardBooking; history: BookingHistoryEntry[]; refunds: DashboardRefund[]; requests: DashboardBooking[]; confirmed: DashboardBooking[] } | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("bookings").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [booking] = await withPayments([data]);
  if (!booking) return null;

  const [history, nearby] = await Promise.all([
    supabase.from("booking_events").select("id, kind, from_status, to_status, note, created_at").eq("booking_id", id).order("id", { ascending: true }),
    // Bookings around the same time, to show a clash or other requests.
    supabase
      .from("bookings")
      .select(COLUMNS)
      .in("status", ["awaiting_approval", "confirmed"])
      .lt("starts_at", booking.busyUntil)
      .gt("busy_until", booking.startsAt),
  ]);
  for (const result of [history, nearby]) if (result.error) throw result.error;

  let refunds: DashboardRefund[] = [];
  const paymentRow = await supabase.from("payments").select("id").eq("booking_id", id).maybeSingle();
  if (paymentRow.error) throw paymentRow.error;
  if (paymentRow.data) {
    const result = await supabase
      .from("refunds")
      .select("id, amount_paise, status, reason, created_at")
      .eq("payment_id", paymentRow.data.id)
      .order("created_at", { ascending: true });
    if (result.error) throw result.error;
    refunds = (result.data ?? []).map((row) => ({ id: row.id, amountPaise: row.amount_paise, status: row.status, reason: row.reason, createdAt: row.created_at }));
  }

  const around = (nearby.data ?? []).map((row) => bookingFrom(row, new Map()));
  return {
    booking,
    history: (history.data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      fromStatus: row.from_status,
      toStatus: row.to_status,
      note: row.note,
      createdAt: row.created_at,
    })),
    refunds,
    requests: around.filter((item) => item.status === "awaiting_approval"),
    confirmed: around.filter((item) => item.status === "confirmed"),
  };
};

/** Requests and confirmed sessions overlapping a stretch of time (the Availability page's preview and time-off warnings). */
export const loadActiveBetween = async (from: number, to: number): Promise<DashboardBooking[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("bookings")
    .select(COLUMNS)
    .in("status", ["awaiting_approval", "confirmed"])
    .lt("starts_at", new Date(to).toISOString())
    .gt("busy_until", new Date(from).toISOString())
    .order("starts_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((row) => bookingFrom(row, new Map()));
};

/** How many requests are waiting for a decision (the navigation's badge). */
export const countRequests = async (): Promise<number> => {
  const supabase = await getSupabase();
  const { count, error } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "awaiting_approval");
  if (error) throw error;
  return count ?? 0;
};
