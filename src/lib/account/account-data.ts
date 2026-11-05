import { isLocale } from "@/config/i18n.config";
import { getSupabase } from "@/lib/supabase/client";
import type { AccountBooking, AccountProfile, AccountRole, BirthDetails, BookingDetailsInput, Gender, Json, Locale, PaymentStatus, SavedKundli } from "@/types";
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
};

/** The amount isn't readable as a column; it comes from `booking_amounts()` (`loadAmounts`). */
const BOOKING_COLUMNS = "id, reference, service_slug, starts_at, ends_at, status, meet_url, confirm_by, paid_by, made_by, hold_expires_at";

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
  made_by: string | null;
  hold_expires_at: string | null;
};

type Payments = Map<string, { status: PaymentStatus; refundedPaise: number }>;

type Amounts = Map<string, number>;

type Notes = Map<string, NonNullable<AccountBooking["notes"]>>;

const bookingFrom = (row: BookingRowLite, payments: Payments, amounts: Amounts, notes: Notes = new Map()): AccountBooking => ({
  id: row.id,
  reference: row.reference,
  serviceSlug: row.service_slug,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  status: row.status,
  amountPaise: amounts.get(row.id) ?? 0,
  meetUrl: row.meet_url,
  confirmBy: row.confirm_by,
  payment: payments.get(row.id) ?? null,
  paidBy: row.paid_by,
  // Only a payment link Siddhesh sent can be paid from here (a client's own unfinished payment can't).
  payBy: row.status === "held" && row.made_by ? row.hold_expires_at : null,
  notes: notes.get(row.id) ?? null,
});

/**
 * What Siddhesh shared after sessions, by booking id: his note and the files
 * in Storage (`session-files/<booking id>/`). Row-level security and Storage
 * policies show a person only their own; a failure just leaves notes out.
 */
const loadNotes = async (bookings: { id: string; status: string }[]): Promise<Notes> => {
  const held = bookings.filter((booking) => booking.status === "confirmed" || booking.status === "completed").map((booking) => booking.id);
  if (held.length === 0) return new Map();
  try {
    const supabase = await getSupabase();
    const [notes, files] = await Promise.all([
      supabase.from("session_notes").select("booking_id, body").in("booking_id", held),
      Promise.all(held.map((id) => supabase.storage.from("session-files").list(id).then((result) => [id, result.data ?? []] as const))),
    ]);
    const bodies = new Map((notes.data ?? []).map((row) => [row.booking_id, row.body.trim()]));
    const found: Notes = new Map();
    for (const [id, list] of files) {
      const body = bodies.get(id) ?? "";
      const named = list.filter((item) => item.id).map((item) => ({ path: `${id}/${item.name}`, name: item.name }));
      if (body || named.length > 0) found.set(id, { body, files: named });
    }
    return found;
  } catch {
    return new Map();
  }
};

/** A short-lived link to one of the person's session files. */
export const sessionFileUrl = async (path: string): Promise<string> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.storage.from("session-files").createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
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
  return new Map((data ?? []).map((row) => [row.id, row.amount_paise]));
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
    // Only the person's own: admins can read every booking, which belong in the dashboard instead.
    supabase.from("bookings").select(BOOKING_COLUMNS).eq("user_id", userId).order("starts_at", { ascending: false }),
    supabase.from("saved_kundlis").select("id, label, birth, created_at").order("created_at", { ascending: false }),
  ]);
  for (const result of [profile, role, bookings, kundlis]) if (result.error) throw result.error;
  if (!profile.data) throw new Error("profile missing");

  const ids = (bookings.data ?? []).map((row) => row.id);
  const [payments, amounts, notes] = await Promise.all([loadPayments(ids), loadAmounts(ids), loadNotes(bookings.data ?? [])]);

  return {
    profile: profileFrom(profile.data),
    role: role.data ?? "client",
    bookings: (bookings.data ?? []).map((row) => bookingFrom(row, payments, amounts, notes)),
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

/** What the client shared for one of their bookings, and the WhatsApp number on it (to change them before the session). */
export const loadBookingDetails = async (bookingId: string): Promise<{ details: BookingDetailsInput; phone: string }> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("bookings").select("details, contact_phone").eq("id", bookingId).single();
  if (error) throw error;
  return { details: (data.details ?? {}) as BookingDetailsInput, phone: data.contact_phone ?? "" };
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
