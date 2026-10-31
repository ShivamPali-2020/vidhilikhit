import { isLocale } from "@/config/i18n.config";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountBooking, AccountProfile, AccountRole, BirthDetails, Gender, Json, Locale, OwnerBooking, PaymentStatus, SavedKundli } from "@/types";
import { birthFromJson, birthToJson } from "./birth-json";

/**
 * The signed-in person's own data, read and written straight from the browser
 * under row-level security (the database only ever returns their rows).
 * Every function throws when Supabase answers with an error; the page shows a
 * retry message.
 */

/** Everything the account page shows. */
export type AccountData = {
  profile: AccountProfile;
  role: AccountRole;
  /** The person's own bookings. */
  bookings: AccountBooking[];
  kundlis: SavedKundli[];
  /** Owner and admins only: every client's bookings waiting for confirmation, and confirmed ones still to come. */
  owner: { pending: OwnerBooking[]; upcoming: OwnerBooking[] } | null;
};

const BOOKING_COLUMNS = "id, reference, service_slug, starts_at, ends_at, status, amount_paise, meet_url, confirm_by";
const OWNER_COLUMNS = `${BOOKING_COLUMNS}, contact_name, contact_email, contact_phone, details`;

type BookingRowLite = {
  id: string;
  reference: string;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  status: AccountBooking["status"];
  amount_paise: number;
  meet_url: string | null;
  confirm_by: string | null;
};

type Payments = Map<string, { status: PaymentStatus; refundedPaise: number }>;

const bookingFrom = (row: BookingRowLite, payments: Payments): AccountBooking => ({
  id: row.id,
  reference: row.reference,
  serviceSlug: row.service_slug,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  status: row.status,
  amountPaise: row.amount_paise,
  meetUrl: row.meet_url,
  confirmBy: row.confirm_by,
  payment: payments.get(row.id) ?? null,
});

const ownerBookingFrom = (
  row: BookingRowLite & { contact_name: string; contact_email: string; contact_phone: string; details: Json },
  payments: Payments,
): OwnerBooking => {
  const details = (row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {}) as Record<string, Json | undefined>;
  return {
    ...bookingFrom(row, payments),
    contactName: row.contact_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    birth: birthFromJson(details.birth),
    partner: birthFromJson(details.partner),
    address: typeof details.address === "string" ? details.address : "",
    question: typeof details.question === "string" ? details.question : "",
  };
};

/** The payments of some bookings, by booking id (row-level security shows only the ones this person may see). */
const loadPayments = async (bookingIds: string[]): Promise<Payments> => {
  if (bookingIds.length === 0) return new Map();
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("payments").select("booking_id, status, refunded_paise").in("booking_id", bookingIds);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.booking_id, { status: row.status, refundedPaise: row.refunded_paise }]));
};

/** Owner and admins: bookings to confirm (soonest deadline first) and confirmed sessions to come. */
const loadOwnerDesk = async (): Promise<NonNullable<AccountData["owner"]>> => {
  const supabase = await getSupabase();
  const [pending, upcoming] = await Promise.all([
    supabase.from("bookings").select(OWNER_COLUMNS).eq("status", "awaiting_approval").order("confirm_by", { ascending: true }),
    supabase
      .from("bookings")
      .select(OWNER_COLUMNS)
      .eq("status", "confirmed")
      .gte("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(50),
  ]);
  for (const result of [pending, upcoming]) if (result.error) throw result.error;
  const rows = [...(pending.data ?? []), ...(upcoming.data ?? [])];
  const payments = await loadPayments(rows.map((row) => row.id));
  return {
    pending: (pending.data ?? []).map((row) => ownerBookingFrom(row, payments)),
    upcoming: (upcoming.data ?? []).map((row) => ownerBookingFrom(row, payments)),
  };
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

/**
 * Loads the account. First claims any guest bookings made with this verified
 * email since the last visit, so they appear in the list straight away.
 */
export const loadAccount = async (userId: string): Promise<AccountData> => {
  const supabase = await getSupabase();
  const claimed = await supabase.rpc("claim_my_bookings");
  if (claimed.error) throw claimed.error;

  const [profile, role, bookings, kundlis] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).single(),
    supabase.rpc("my_role"),
    // Only the person's own: admins can read every booking, which belong on the owner desk instead.
    supabase.from("bookings").select(BOOKING_COLUMNS).eq("user_id", userId).order("starts_at", { ascending: false }),
    supabase.from("saved_kundlis").select("id, label, birth, created_at").order("created_at", { ascending: false }),
  ]);
  for (const result of [profile, role, bookings, kundlis]) if (result.error) throw result.error;
  if (!profile.data) throw new Error("profile missing");

  const roleName: AccountRole = role.data ?? "client";
  const [payments, owner] = await Promise.all([
    loadPayments((bookings.data ?? []).map((row) => row.id)),
    roleName === "client" ? Promise.resolve(null) : loadOwnerDesk(),
  ]);

  return {
    profile: profileFrom(profile.data),
    role: roleName,
    bookings: (bookings.data ?? []).map((row) => bookingFrom(row, payments)),
    owner,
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
