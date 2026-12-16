import { birthFromJson } from "@/lib/account/birth-json";
import { getSupabase } from "@/lib/supabase/client";
import type { BirthDetails, ClientAccountState, ClientRecord, ClientVisit, DashboardBooking, DashboardReview, Json } from "@/types";
import { loadBookings } from "./dashboard-data";
import { loadReviewsByEmail } from "./reviews-data";

type RecordRow = {
  email: string;
  full_name: string;
  phone: string;
  locale: string;
  gender: string | null;
  birth_details: Json | null;
  added_by_name: string | null;
  added_at: string | null;
  created_at: string;
};

const recordFrom = (row: RecordRow): ClientRecord => ({
  email: row.email,
  name: row.full_name,
  phone: row.phone,
  locale: row.locale,
  gender: row.gender === "male" || row.gender === "female" ? row.gender : null,
  birth: birthFromJson(row.birth_details),
  addedByName: row.added_at ? row.added_by_name : null,
  createdAt: row.added_at ?? row.created_at,
});

/**
 * The client's profile under this email: their one record (what they set on
 * their account page, and what the team typed when adding or correcting
 * them), or null when they have no account. Throws on an error.
 */
export const loadClientRecord = async (email: string): Promise<ClientRecord | null> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("email, full_name, phone, locale, gender, birth_details, added_by_name, added_at, created_at")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return data ? recordFrom(data as RecordRow) : null;
};

/**
 * One client's page: their bookings, their profile (`record`; `profile` is
 * its name, number and birth details), whether they ever signed in to their
 * account (`account`), their reviews, and their earliest plan (`plan`, for
 * someone who only has one). Throws on an error.
 */
export const loadClient = async (
  email: string,
): Promise<{
  bookings: DashboardBooking[];
  profile: { name: string; phone: string; birth: BirthDetails | null } | null;
  account: ClientAccountState;
  reviews: DashboardReview[];
  record: ClientRecord | null;
  plan: { contactName: string; locale: string; createdAt: string } | null;
}> => {
  const supabase = await getSupabase();
  const [bookings, record, account, reviews, plan] = await Promise.all([
    loadBookings({ email, limit: 500 }),
    loadClientRecord(email),
    supabase.rpc("client_account", { p_email: email }),
    loadReviewsByEmail(email).catch(() => []),
    supabase.from("client_subscriptions").select("contact_name, locale, created_at").eq("email", email.toLowerCase()).order("created_at").limit(1).maybeSingle(),
  ]);
  if (account.error) throw account.error;
  if (plan.error) throw plan.error;
  return {
    bookings,
    profile: record ? { name: record.name, phone: record.phone, birth: record.birth } : null,
    account: account.data === "used" || account.data === "ready" ? account.data : null,
    reviews,
    record,
    plan: plan.data ? { contactName: plan.data.contact_name, locale: plan.data.locale, createdAt: plan.data.created_at } : null,
  };
};

/** The client's latest visits made while signed in (`client_visits()`: the 20 newest of the last 90 days). Throws on an error. */
export const loadClientVisits = async (email: string): Promise<ClientVisit[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("client_visits", { p_email: email });
  if (error) throw error;
  return Array.isArray(data) ? (data as unknown as ClientVisit[]) : [];
};
