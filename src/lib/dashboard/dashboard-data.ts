import { answerRows, questionsOf, snapshotOf } from "@/lib/combos/combo";
import { birthFromJson } from "@/lib/account/birth-json";
import { bookedOfferFrom, gatewayOfferFrom } from "@/lib/offers/details";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountRole, BookingHistoryEntry, CalendarFlag, DashboardBooking, DashboardPayment, DashboardRefund, Json, ListPage, OwedRefund } from "@/types";
import { PAGE_SIZE, totalOf } from "./paging";

/**
 * What the dashboard reads, straight from Supabase in the browser. Row-level
 * security shows the team every client's bookings and history; payments,
 * refunds and amounts only owners (team members get none, so their amounts
 * are null and their payments missing). Changes go through the backend
 * (`api.confirmBooking` and friends). Every function throws on an error.
 */

/** The amount isn't readable as a column; owners get it from `booking_amounts()`. */
const COLUMNS =
  "id, reference, user_id, service_slug, starts_at, ends_at, busy_until, status, meet_url, confirm_by, created_at, locale, contact_name, contact_email, contact_phone, details, combo, questions, subscription_id, subscription_line, plan_label, made_by, paid_by, hold_expires_at, offer_id, offer_label, gateway_offer, calendar_flag";

type Row = {
  id: string;
  reference: string;
  user_id: string | null;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  busy_until: string;
  status: DashboardBooking["status"];
  meet_url: string | null;
  confirm_by: string | null;
  created_at: string;
  locale: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  details: Json;
  /** Left out by the bookings list's search (`dashboard_bookings()`), which doesn't show answers. */
  combo?: Json | null;
  questions?: Json | null;
  subscription_id?: string | null;
  subscription_line?: string | null;
  plan_label?: string | null;
  /** Also left out by the list's search: shown on the booking's page. */
  calendar_flag?: Json | null;
  made_by: string | null;
  paid_by: DashboardBooking["paidBy"];
  hold_expires_at: string | null;
  offer_id: string | null;
  offer_label: string | null;
  gateway_offer: string | null;
};

type Amount = { amountPaise: number; price: NonNullable<DashboardBooking["price"]> };
type Money = { payments: Map<string, DashboardPayment>; amounts: Map<string, Amount> };

const NO_MONEY: Money = { payments: new Map(), amounts: new Map() };

const bookingFrom = (row: Row, money: Money): DashboardBooking => {
  const details = (row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {}) as Record<string, Json | undefined>;
  const combo = snapshotOf(row.combo);
  const questions = combo ? null : questionsOf(row.questions);
  return {
    id: row.id,
    reference: row.reference,
    hasAccount: row.user_id !== null,
    serviceSlug: row.service_slug,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    busyUntil: row.busy_until,
    status: row.status,
    amountPaise: money.amounts.get(row.id)?.amountPaise ?? null,
    price: money.amounts.get(row.id)?.price ?? null,
    offerId: row.offer_id ?? null,
    offerLabel: row.offer_label ?? null,
    gatewayOffer: row.gateway_offer ?? null,
    meetUrl: row.meet_url,
    confirmBy: row.confirm_by,
    madeByTeam: row.made_by !== null,
    paidBy: row.paid_by,
    holdExpiresAt: row.status === "held" ? row.hold_expires_at : null,
    createdAt: row.created_at,
    locale: row.locale,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    birth: birthFromJson(details.birth),
    partner: birthFromJson(details.partner),
    address: typeof details.address === "string" ? details.address : "",
    question: typeof details.question === "string" ? details.question : "",
    combo: combo ? { consultations: combo.consultations, answers: answerRows(combo.form, details.answers, "en") } : null,
    extra: questions ? answerRows(questions, details.answers, "en") : [],
    questions,
    plan: row.subscription_id && row.subscription_line ? { subscriptionId: row.subscription_id, lineId: row.subscription_line, label: row.plan_label ?? "" } : null,
    payment: money.payments.get(row.id) ?? null,
    calendarFlag: (row.calendar_flag ?? null) as CalendarFlag | null,
  };
};

/** Payments and amounts of some bookings: all for owners, none for team members (row-level security and `booking_amounts()`). */
const loadMoney = async (bookingIds: string[]): Promise<Money> => {
  if (bookingIds.length === 0) return NO_MONEY;
  const supabase = await getSupabase();
  const [payments, amounts] = await Promise.all([
    supabase
      .from("payments")
      .select("booking_id, status, refunded_paise, provider, provider_order_id, provider_payment_id, method, failure_reason, failed_at")
      .in("booking_id", bookingIds),
    supabase.rpc("booking_amounts", { p_ids: bookingIds }),
  ]);
  if (payments.error) throw payments.error;
  if (amounts.error) throw amounts.error;
  return {
    payments: new Map(
      (payments.data ?? []).map((row) => [
        row.booking_id,
        {
          status: row.status,
          refundedPaise: row.refunded_paise,
          provider: row.provider,
          providerOrderId: row.provider_order_id,
          providerPaymentId: row.provider_payment_id,
          method: row.method,
          failureReason: row.failure_reason,
          failedAt: row.failed_at,
        },
      ]),
    ),
    amounts: new Map(
      (amounts.data ?? []).map((row) => [
        row.id,
        {
          amountPaise: row.amount_paise,
          price: {
            listPaise: row.list_price_paise ?? null,
            offerDiscountPaise: row.offer_discount_paise ?? 0,
            gatewayDiscountPaise: row.gateway_discount_paise ?? 0,
            offer: bookedOfferFrom(row.offer_details),
            gatewayOffer: gatewayOfferFrom(row.gateway_offer_details),
          },
        },
      ]),
    ),
  };
};

const withPayments = async (rows: Row[]): Promise<DashboardBooking[]> => {
  const money = await loadMoney(rows.map((row) => row.id));
  return rows.map((row) => bookingFrom(row, money));
};

/** The signed-in person's role (`public.my_role()`): owners and team members (`admin`) may use the dashboard. */
export const loadRole = async (): Promise<AccountRole> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("my_role");
  if (error) throw error;
  return data ?? "client";
};

/**
 * The home page's desk: requests to confirm (soonest deadline first),
 * confirmed sessions to come, and payment links the team sent that aren't
 * paid yet (soonest deadline first).
 */
export const loadDesk = async (): Promise<{ requests: DashboardBooking[]; upcoming: DashboardBooking[]; links: DashboardBooking[] }> => {
  const supabase = await getSupabase();
  const [requests, upcoming, links] = await Promise.all([
    supabase.from("bookings").select(COLUMNS).eq("status", "awaiting_approval").order("confirm_by", { ascending: true }),
    supabase
      .from("bookings")
      .select(COLUMNS)
      .eq("status", "confirmed")
      .gte("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(200),
    supabase.from("bookings").select(COLUMNS).eq("status", "held").not("made_by", "is", null).order("hold_expires_at", { ascending: true }),
  ]);
  for (const result of [requests, upcoming, links]) if (result.error) throw result.error;
  const lists = { requests: requests.data ?? [], upcoming: upcoming.data ?? [], links: links.data ?? [] };
  const money = await loadMoney([...lists.requests, ...lists.upcoming, ...lists.links].map((row) => row.id));
  return {
    requests: lists.requests.map((row) => bookingFrom(row, money)),
    upcoming: lists.upcoming.map((row) => bookingFrom(row, money)),
    links: lists.links.map((row) => bookingFrom(row, money)),
  };
};

/**
 * One client's bookings, latest session first (their page). A client's
 * unfinished payments are left out; the team's payment links stay (waiting,
 * or not paid in time).
 */
export const loadBookings = async (options: { email: string; limit?: number }): Promise<DashboardBooking[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("bookings")
    .select(COLUMNS)
    .or("status.not.in.(held,expired),made_by.not.is.null")
    .eq("contact_email", options.email.toLowerCase())
    .order("starts_at", { ascending: false })
    .limit(options.limit ?? 500);
  if (error) throw error;
  return withPayments(data ?? []);
};

/** A client's latest booking (what they last shared, for New booking), or null. */
export const loadLatestBooking = async (email: string): Promise<DashboardBooking | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("bookings")
    .select(COLUMNS)
    .or("status.not.in.(held,expired),made_by.not.is.null")
    .eq("contact_email", email.toLowerCase())
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const [booking] = await withPayments(data ?? []);
  return booking ?? null;
};

/** The Bookings page's tabs. */
export type BookingsTab = "requests" | "upcoming" | "past" | "closed";

/**
 * One page of the Bookings page (`dashboard_bookings()`): a tab in its order
 * (requests by deadline, upcoming soonest first, past and cancelled latest
 * first), or a search through every tab, latest first, with how many there
 * are. With amounts and payments for owners.
 */
export const loadBookingsPage = async (options: { tab: BookingsTab; query?: string; offset?: number; limit?: number }): Promise<ListPage<DashboardBooking>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_bookings", {
    p_tab: options.tab,
    p_query: options.query?.trim() || null,
    p_limit: options.limit ?? PAGE_SIZE,
    p_offset: options.offset ?? 0,
  });
  if (error) throw error;
  const rows = data ?? [];
  return { rows: await withPayments(rows), total: totalOf(rows) };
};

/** How many bookings each tab of the Bookings page holds. */
export const loadBookingCounts = async (): Promise<Record<BookingsTab, number>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_booking_counts");
  if (error) throw error;
  const row = data?.[0];
  return { requests: Number(row?.requests ?? 0), upcoming: Number(row?.upcoming ?? 0), past: Number(row?.past ?? 0), closed: Number(row?.closed ?? 0) };
};

/** A page of the bookings made with one offer, newest first, with how many there are (cancelled and declined ones too). */
export const loadOfferBookings = async (offerId: string, offset = 0, limit = PAGE_SIZE): Promise<ListPage<DashboardBooking>> => {
  const supabase = await getSupabase();
  const { data, error, count } = await supabase
    .from("bookings")
    .select(COLUMNS, { count: "exact" })
    .eq("offer_id", offerId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { rows: await withPayments(data ?? []), total: count ?? 0 };
};

/**
 * The refunds of a booking or a plan, oldest first (owners; none for team
 * members): at the gateway, sent by hand, and still to send by hand.
 */
export const loadRefunds = async (column: "booking_id" | "subscription_id", id: string): Promise<DashboardRefund[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("refunds")
    .select("id, amount_paise, status, reason, created_at, by_hand, via, reference, refunded_on, note, by_name, replaced_by_hand")
    .eq(column, id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    amountPaise: row.amount_paise,
    status: row.status,
    reason: row.reason,
    createdAt: row.created_at,
    byHand: row.by_hand,
    via: row.via,
    reference: row.reference,
    refundedOn: row.refunded_on,
    note: row.note,
    byName: row.by_name,
    replacedByHand: row.replaced_by_hand,
  }));
};

/**
 * Owners: refunds the gateway refused, still to send by hand, oldest first,
 * with their bookings (docs/booking-payments/SKILL.md → Refunds by hand).
 * Team members get none (row-level security).
 */
export const loadOwedRefunds = async (): Promise<OwedRefund[]> => {
  const supabase = await getSupabase();
  const owed = await supabase.from("refunds").select("id, amount_paise, created_at, booking_id").eq("status", "owed").order("created_at", { ascending: true }).limit(100);
  if (owed.error) throw owed.error;
  const rows = (owed.data ?? []).filter((row): row is typeof row & { booking_id: string } => Boolean(row.booking_id));
  if (rows.length === 0) return [];
  const bookings = await supabase.from("bookings").select("id, contact_name, service_slug, reference").in("id", rows.map((row) => row.booking_id));
  if (bookings.error) throw bookings.error;
  const byId = new Map((bookings.data ?? []).map((row) => [row.id, row]));
  return rows.flatMap((row) => {
    const booking = byId.get(row.booking_id);
    return booking
      ? [{ id: row.id, amountPaise: row.amount_paise, createdAt: row.created_at, bookingId: row.booking_id, contactName: booking.contact_name, serviceSlug: booking.service_slug, reference: booking.reference }]
      : [];
  });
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
  // Paid directly: how and its reference (owners; nothing comes back for team members).
  if (booking.paidBy === "outside") {
    const direct = await supabase.rpc("booking_direct_payments", { p_ids: [id] });
    if (direct.error) throw direct.error;
    const [row] = direct.data ?? [];
    if (row) booking.directPayment = { method: row.paid_via, reference: row.paid_reference };
  }
  // Paid with a plan's credit: whether that plan was cancelled since (a request can still be confirmed; the page says so).
  if (booking.plan) {
    const plan = await supabase.from("client_subscriptions").select("status").eq("id", booking.plan.subscriptionId).maybeSingle();
    if (plan.error) throw plan.error;
    booking.plan.cancelled = plan.data?.status === "cancelled";
  }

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

  // Owners only: a team member reads no refunds (row-level security).
  const refunds = await loadRefunds("booking_id", id);

  const around = (nearby.data ?? []).map((row) => bookingFrom(row, NO_MONEY));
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
  return (data ?? []).map((row) => bookingFrom(row, NO_MONEY));
};

/** How many requests are waiting for a decision (the navigation's badge). */
export const countRequests = async (): Promise<number> => {
  const supabase = await getSupabase();
  const { count, error } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "awaiting_approval");
  if (error) throw error;
  return count ?? 0;
};
