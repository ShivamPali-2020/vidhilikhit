import { questionsOf, snapshotOf, type ComboSnapshot } from "@/lib/combos/combo";
import { lineBalance } from "@/lib/subscriptions/credits";
import type { BadgeColor, BadgeKind, BadgeOverrides, BadgeSetting } from "@/lib/clients/badges";
import { cleanSnapshot } from "@/lib/subscriptions/plans";
import { isLocale } from "@/config/i18n.config";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountBooking, AccountProfile, AccountRole, BirthDetails, BookingDetailsInput, ClientSubscription, ComboFormItem, Gender, Json, ListPage, Locale, PaymentStatus, PlanWords, SavedKundli } from "@/types";
import type { BookingFilter } from "@/components/section/account/bookings-view";
import { birthFromJson, birthToJson } from "./birth-json";

/**
 * The signed-in person's own data, read and written straight from the browser
 * under row-level security (the database only ever returns their rows).
 * Every function throws when Supabase answers with an error; the page shows a
 * retry message.
 */

/** Bookings shown per page on the customer's Account → Bookings list. */
export const BOOKINGS_PAGE_SIZE = 10;

/** Database summary of the signed-in customer's bookings across all tabs. */
export type AccountBookingsSummary = {
  counts: { upcoming: number; completed: number; past: number; all: number };
  heldSessions: number;
  firstHeldAt: string | null;
  spotlight: AccountBooking | null;
  latest: AccountBooking | null;
  latestWithNotes: AccountBooking | null;
};

/** Everything the account page shows on initial load. */
export type AccountData = {
  profile: AccountProfile;
  role: AccountRole;
  bookingsSummary: AccountBookingsSummary;
  kundlis: SavedKundli[];
};

/** The amount isn't readable as a column; it comes from `booking_amounts()` (`loadAmounts`). */
const BOOKING_COLUMNS = "id, reference, service_slug, starts_at, ends_at, status, meet_url, confirm_by, paid_by, plan_label, made_by, hold_expires_at, offer_label, combo";

type BookingRowLite = {
  id: string;
  reference: string;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  status: AccountBooking["status"];
  meet_url: string | null;
  confirm_by: string | null;
  paid_by: AccountBooking["paidBy"];
  plan_label: string | null;
  made_by: string | null;
  hold_expires_at: string | null;
  offer_label: string | null;
  combo: Json | null;
};

type Payments = Map<string, { status: PaymentStatus; refundedPaise: number }>;

/** What each booking cost, and what offers took off. */
type Amounts = Map<string, { amountPaise: number; offerDiscountPaise: number; gatewayDiscountPaise: number }>;

type Notes = Map<string, NonNullable<AccountBooking["notes"]>>;

const bookingFrom = (row: BookingRowLite, payments: Payments, amounts: Amounts, notes: Notes = new Map()): AccountBooking => ({
  id: row.id,
  reference: row.reference,
  serviceSlug: row.service_slug,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  status: row.status,
  amountPaise: amounts.get(row.id)?.amountPaise ?? 0,
  meetUrl: row.meet_url,
  confirmBy: row.confirm_by,
  payment: payments.get(row.id) ?? null,
  paidBy: row.paid_by,
  planLabel: row.plan_label ?? null,
  ownBooking: row.made_by === null,
  offer: row.offer_label && amounts.get(row.id)?.offerDiscountPaise ? { label: row.offer_label, discountPaise: amounts.get(row.id)?.offerDiscountPaise ?? 0 } : null,
  gatewayDiscountPaise: amounts.get(row.id)?.gatewayDiscountPaise ?? 0,
  // Only a payment link Siddhesh sent can be paid from here (a client's own unfinished payment can't).
  payBy: row.status === "held" && row.made_by ? row.hold_expires_at : null,
  notes: notes.get(row.id) ?? null,
  consultations: snapshotOf(row.combo)?.consultations ?? null,
});

/**
 * What Siddhesh shared after sessions, by booking id: his note and the names
 * of the files he emailed with it (the files aren't stored; they're in the
 * client's email). Row-level security shows a person only their own; a
 * failure just leaves notes out.
 */
const loadNotes = async (bookings: { id: string; status: string }[]): Promise<Notes> => {
  const held = bookings.filter((booking) => booking.status === "confirmed" || booking.status === "completed").map((booking) => booking.id);
  if (held.length === 0) return new Map();
  try {
    const supabase = await getSupabase();
    const { data, error } = await supabase.from("session_notes").select("booking_id, body, files").in("booking_id", held);
    if (error) return new Map();
    const found: Notes = new Map();
    for (const row of data ?? []) {
      const body = row.body.trim();
      const files = (row.files ?? []).map((file) => ({ name: file.name, size: file.size, sentAt: file.sent_at }));
      if (body || files.length > 0) found.set(row.booking_id, { body, files });
    }
    return found;
  } catch {
    return new Map();
  }
};

/** The payments of some bookings, by booking id (row-level security shows only the ones this person may see). */
const loadPayments = async (bookingIds: string[]): Promise<Payments> => {
  if (bookingIds.length === 0) return new Map();
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("payments").select("booking_id, status, refunded_paise").in("booking_id", bookingIds);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.booking_id, { status: row.status, refundedPaise: row.refunded_paise }]));
};

/** The amounts of the person's own bookings (`booking_amounts()`: the column itself isn't readable). */
const loadAmounts = async (bookingIds: string[]): Promise<Amounts> => {
  if (bookingIds.length === 0) return new Map();
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("booking_amounts", { p_ids: bookingIds });
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [row.id, { amountPaise: row.amount_paise, offerDiscountPaise: row.offer_discount_paise ?? 0, gatewayDiscountPaise: row.gateway_discount_paise ?? 0 }]),
  );
};

const PROFILE_COLUMNS = "id, email, full_name, phone, locale, birth_details, gender";

type ProfileRow = {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  locale: string;
  birth_details: Json | null;
  gender: AccountProfile["gender"];
};

const profileFrom = (row: ProfileRow): AccountProfile => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
  phone: row.phone,
  locale: isLocale(row.locale) ? row.locale : "en",
  birthDetails: birthFromJson(row.birth_details),
  gender: row.gender,
});

/** Just the profile (for the personal touches when the account page isn't shown). */
export const loadProfile = async (userId: string): Promise<AccountProfile> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).single();
  if (error) throw error;
  return profileFrom(data);
};

/** Hydrates raw booking rows with their payments, private amounts, and session notes. */
const hydrateBookings = async (rows: BookingRowLite[]): Promise<AccountBooking[]> => {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [payments, amounts, notes] = await Promise.all([loadPayments(ids), loadAmounts(ids), loadNotes(rows)]);
  return rows.map((row) => bookingFrom(row, payments, amounts, notes));
};

/** Loads summary counts, held-session standing, and up to 3 hydrated overview bookings. */
export const loadAccountBookingsSummary = async (): Promise<AccountBookingsSummary> => {
  const supabase = await getSupabase();
  const { data: summaryRows, error } = await supabase.rpc("my_bookings_summary");
  if (error) throw error;
  const raw = summaryRows?.[0];
  const ids = [...new Set([raw?.spotlight_id, raw?.latest_id, raw?.latest_notes_id].filter((id): id is string => Boolean(id)))];

  const hydratedById = new Map<string, AccountBooking>();
  if (ids.length > 0) {
    const { data: bookingRows, error: rowsError } = await supabase.from("bookings").select(BOOKING_COLUMNS).in("id", ids);
    if (rowsError) throw rowsError;
    for (const item of await hydrateBookings((bookingRows ?? []) as BookingRowLite[])) hydratedById.set(item.id, item);
  }

  return {
    counts: {
      upcoming: Number(raw?.upcoming ?? 0),
      completed: Number(raw?.completed ?? 0),
      past: Number(raw?.past ?? 0),
      all: Number(raw?.total ?? 0),
    },
    heldSessions: Number(raw?.held_sessions ?? 0),
    firstHeldAt: raw?.first_held_at ?? null,
    spotlight: raw?.spotlight_id ? (hydratedById.get(raw.spotlight_id) ?? null) : null,
    latest: raw?.latest_id ? (hydratedById.get(raw.latest_id) ?? null) : null,
    latestWithNotes: raw?.latest_notes_id ? (hydratedById.get(raw.latest_notes_id) ?? null) : null,
  };
};

/** One server-paginated page (`limit = 10`) of the signed-in customer's bookings. */
export const loadMyBookingsPage = async (
  filter: BookingFilter,
  offset = 0,
  limit = BOOKINGS_PAGE_SIZE,
  excludeId: string | null = null,
): Promise<ListPage<AccountBooking>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("my_bookings_page", {
    p_filter: filter,
    p_limit: limit,
    p_offset: offset,
    p_exclude_id: excludeId,
  });
  if (error) throw error;
  const rows = (data ?? []) as (BookingRowLite & { total: number })[];
  return {
    rows: await hydrateBookings(rows),
    total: Number(rows[0]?.total ?? 0),
  };
};

/**
 * Loads the account. First claims any guest bookings made with this verified
 * email since the last visit, so they appear in the summary straight away.
 */
export const loadAccount = async (userId: string): Promise<AccountData> => {
  const supabase = await getSupabase();
  const claimed = await supabase.rpc("claim_my_bookings");
  if (claimed.error) throw claimed.error;

  const [profile, role, bookingsSummary, kundlis] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).single(),
    supabase.rpc("my_role"),
    loadAccountBookingsSummary(),
    supabase.from("saved_kundlis").select("id, label, birth, created_at").order("created_at", { ascending: false }),
  ]);
  for (const result of [profile, role, kundlis]) if (result.error) throw result.error;
  if (!profile.data) throw new Error("profile missing");

  return {
    profile: profileFrom(profile.data),
    role: role.data ?? "client",
    bookingsSummary,
    kundlis: (kundlis.data ?? []).flatMap((row) => {
      const birth = birthFromJson(row.birth);
      return birth ? [{ id: row.id, label: row.label, birth, createdAt: row.created_at }] : [];
    }),
  };
};

/** What the profile form can change. */
export type ProfileChanges = {
  fullName: string;
  phone: string;
  locale: Locale;
  birthDetails: BirthDetails | null;
  gender: Gender | null;
};

/** Saves the profile form. */
export const updateProfile = async (userId: string, changes: ProfileChanges): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: changes.fullName.trim().slice(0, 80),
      phone: changes.phone.trim().slice(0, 20),
      locale: changes.locale,
      birth_details: changes.birthDetails ? birthToJson(changes.birthDetails) : null,
      gender: changes.gender,
    })
    .eq("id", userId);
  if (error) throw error;
};

/** Keeps a chart in the account; returns it as saved. */
export const saveKundli = async (label: string, birth: BirthDetails): Promise<SavedKundli> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("saved_kundlis")
    .insert({ label: label.trim().slice(0, 80) || birth.date, birth: birthToJson(birth) })
    .select("id, label, created_at")
    .single();
  if (error) throw error;
  return { id: data.id, label: data.label, birth, createdAt: data.created_at };
};

/** Removes a saved chart. */
export const deleteKundli = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("saved_kundlis").delete().eq("id", id);
  if (error) throw error;
};

/**
 * What the client shared for one of their bookings, and the WhatsApp number
 * on it (to change them before the session); for a combo, its form as it was
 * when booked, and for a single consultation its extra questions then.
 */
export const loadBookingDetails = async (
  bookingId: string,
): Promise<{ details: BookingDetailsInput; phone: string; combo: ComboSnapshot | null; questions: ComboFormItem[] | null }> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("bookings").select("details, contact_phone, combo, questions").eq("id", bookingId).single();
  if (error) throw error;
  const combo = snapshotOf(data.combo);
  return { details: (data.details ?? {}) as BookingDetailsInput, phone: data.contact_phone ?? "", combo, questions: combo ? null : questionsOf(data.questions) };
};

/** Whether the signed-in person gets marketing emails (false until they say yes). */
export const loadMarketing = async (): Promise<boolean> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("my_marketing");
  if (error) throw error;
  return data === true;
};

/** Says yes or no to marketing emails, for the account's proven email. */
export const saveMarketing = async (subscribed: boolean): Promise<boolean> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("set_my_marketing", { p_subscribed: subscribed });
  if (error) throw error;
  return data === true;
};

/**
 * The signed-in person's own subscriptions with their credits, scoped to their
 * own email. The query filters by email on purpose: row-level security lets an
 * admin (an owner or the team) read every client's plan for the dashboard, so
 * without this filter the owner's own account page would show everyone's plans.
 */
export const loadMySubscriptions = async (): Promise<ClientSubscription[]> => {
  const supabase = await getSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const email = auth.user?.email?.toLowerCase();
  if (!email) return [];
  const { data, error } = await supabase
    .from("client_subscriptions")
    .select("id, email, contact_name, locale, plan_id, kind, snapshot, starts_at, ends_at, status, source, paid_by, note, created_at")
    .eq("email", email)
    .order("ends_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as {
    id: string; email: string; contact_name: string; locale: string; plan_id: string | null; kind: "plan" | "credits"; snapshot: Json;
    starts_at: string; ends_at: string; status: "active" | "cancelled"; source: "purchased" | "assigned"; paid_by: "online" | "outside" | "free"; note: string | null; created_at: string;
  }[];
  if (rows.length === 0) return [];
  const { data: lines } = await supabase.rpc("subscription_lines", { p_ids: rows.map((row) => row.id) });
  const lineRows = (lines ?? []) as { subscription_id: string; line_id: string; services: unknown; credits: number; adjusted: number; waiting: number; used: number }[];
  return rows.flatMap((row): ClientSubscription[] => {
    const plan = cleanSnapshot(row.snapshot);
    if (!plan) return [];
    return [{
      id: row.id,
      email: row.email,
      contactName: row.contact_name,
      locale: row.locale === "hi" || row.locale === "mr" ? row.locale : "en",
      planId: row.plan_id,
      kind: row.kind === "credits" ? "credits" : "plan",
      plan,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      source: row.source,
      paidBy: row.paid_by,
      amountPaise: null,
      note: row.note,
      createdAt: row.created_at,
      lines: lineRows.filter((line) => line.subscription_id === row.id).map(lineBalance),
    }];
  });
};

/** The badge settings, manual overrides, and the signed-in client's shown tags (for the "Your journey" card). */
export const loadMyBadges = async (): Promise<{
  settings: BadgeSetting[];
  tags: { name: PlanWords; color: BadgeColor }[];
  overrides: BadgeOverrides;
}> => {
  const supabase = await getSupabase();
  const [settings, tags, overrides] = await Promise.all([
    supabase.from("badge_settings").select("kind, enabled, name, color, threshold"),
    supabase.rpc("my_badge_tags"),
    supabase.rpc("my_badge_overrides"),
  ]);
  if (settings.error) throw settings.error;
  const rows = (settings.data ?? []) as { kind: BadgeKind; enabled: boolean; name: Json; color: BadgeColor; threshold: number | null }[];
  const overrideMap: BadgeOverrides = {};
  if (!overrides.error) {
    for (const row of (overrides.data ?? []) as { kind: BadgeKind; granted: boolean }[]) overrideMap[row.kind] = row.granted;
  }
  return {
    settings: rows.map((row) => ({ kind: row.kind, enabled: row.enabled, name: (row.name ?? { en: "" }) as PlanWords, color: row.color, threshold: row.threshold })),
    tags: ((tags.data ?? []) as { name: Json; color: BadgeColor }[]).map((row) => ({ name: (row.name ?? { en: "" }) as PlanWords, color: row.color })),
    overrides: overrideMap,
  };
};
