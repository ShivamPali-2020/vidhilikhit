import { getSupabase } from "@/lib/supabase/client";
import type { BookingPaidBy, BookingStatus, CalendarBooking, CalendarFlag, TimeOffEntry } from "@/types";

/**
 * The Calendar page's reads (docs/dashboard/SKILL.md → Calendar): the
 * bookings in a stretch of dates (`dashboard_calendar()`, light rows, amounts
 * for owners only), the time off in it, and live word of any change (a
 * private Realtime topic carrying only ids and statuses). Google's side comes
 * from the backend (`api.calendarGoogle`). Every load throws on an error.
 */

type CalendarRow = {
  id: string;
  reference: string;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  busy_until: string;
  status: BookingStatus;
  confirm_by: string | null;
  hold_expires_at: string | null;
  created_at: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  locale: string;
  paid_by: BookingPaidBy;
  made_by: string | null;
  meet_url: string | null;
  consultations: number | null;
  calendar_flag: CalendarFlag | null;
  amount_paise: number | null;
};

const bookingFrom = (row: CalendarRow): CalendarBooking => ({
  id: row.id,
  reference: row.reference,
  serviceSlug: row.service_slug,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  busyUntil: row.busy_until,
  status: row.status,
  confirmBy: row.confirm_by,
  holdExpiresAt: row.hold_expires_at,
  createdAt: row.created_at,
  name: row.contact_name,
  email: row.contact_email,
  phone: row.contact_phone,
  locale: row.locale,
  paidBy: row.paid_by,
  madeByTeam: row.made_by !== null,
  meetUrl: row.meet_url,
  consultations: row.consultations,
  flag: row.calendar_flag,
  amountPaise: row.amount_paise,
});

/** The bookings between two instants (at most 62 days), soonest first. */
export const loadCalendarBookings = async (from: string, to: string): Promise<CalendarBooking[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_calendar", { p_from: from, p_to: to });
  if (error) throw error;
  return ((data ?? []) as CalendarRow[]).map(bookingFrom);
};

/** Time off overlapping two instants. */
export const loadTimeOffBetween = async (from: string, to: string): Promise<TimeOffEntry[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("time_off").select("id, starts_at, ends_at, all_day, note").lt("starts_at", to).gt("ends_at", from).order("starts_at");
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: row.id, startsAt: row.starts_at, endsAt: row.ends_at, allDay: row.all_day, note: row.note }));
};

/** The private topic the database broadcasts booking and time-off changes on. */
const TOPIC = "dashboard:bookings";

/**
 * Calls `onChange` whenever a booking or time off changes, on any device
 * (Supabase Realtime; only the team may listen). Returns the unsubscribe.
 */
export const watchCalendar = (onChange: () => void): (() => void) => {
  let stopped = false;
  let unsubscribe = () => {};
  void (async () => {
    const supabase = await getSupabase();
    await supabase.realtime.setAuth();
    if (stopped) return;
    const channel = supabase
      .channel(TOPIC, { config: { private: true } })
      .on("broadcast", { event: "changed" }, () => onChange())
      .subscribe();
    unsubscribe = () => void supabase.removeChannel(channel);
  })().catch((error: unknown) => console.error("live calendar updates unavailable", error));
  return () => {
    stopped = true;
    unsubscribe();
  };
};
