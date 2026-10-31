import { bookingConfig } from "@/config/booking.config";
import { rowFromSettings, settingsFromRow, settingsOf } from "@/lib/booking-rules/availability";
import { getSupabase } from "@/lib/supabase/client";
import type { AvailabilitySettings, Json, SavedAvailability, TimeOffEntry } from "@/types";

/**
 * The Availability page's reads and writes, straight to Supabase: admins may
 * change the hours and time off under row-level security, and the backend
 * reads them each time it works out open times (no rebuild needed). Every
 * function throws on an error.
 */

type TimeOffRow = { id: string; starts_at: string; ends_at: string; all_day: boolean; note: string };

const timeOffFrom = (row: TimeOffRow): TimeOffEntry => ({
  id: row.id,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  allDay: row.all_day,
  note: row.note,
});

/** The settings in force: the saved row, or `booking.config.ts` while nothing is saved. */
export const loadAvailability = async (): Promise<SavedAvailability> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("availability")
    .select("hours, gap_minutes, step_minutes, min_notice_minutes, max_days_ahead, updated_at")
    .maybeSingle();
  if (error) throw error;
  const settings = settingsFromRow(data);
  return settings
    ? { settings, saved: true, updatedAt: data?.updated_at ?? null }
    : { settings: settingsOf(bookingConfig), saved: false, updatedAt: null };
};

/** Saves the hours and session rules; the booking page uses them straight away. */
export const saveAvailability = async (settings: AvailabilitySettings): Promise<SavedAvailability> => {
  const supabase = await getSupabase();
  const row = rowFromSettings(settings);
  const { data, error } = await supabase
    .from("availability")
    .upsert({ id: true, ...row, hours: row.hours as Json })
    .select("updated_at")
    .single();
  if (error) throw error;
  return { settings, saved: true, updatedAt: data.updated_at };
};

/** Time off that hasn't ended yet, soonest first. */
export const loadTimeOff = async (now = Date.now()): Promise<TimeOffEntry[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("time_off")
    .select("id, starts_at, ends_at, all_day, note")
    .gt("ends_at", new Date(now).toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(timeOffFrom);
};

/** Adds time off (also used to undo a removal). */
export const addTimeOff = async (entry: Omit<TimeOffEntry, "id">): Promise<TimeOffEntry> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("time_off")
    .insert({ starts_at: entry.startsAt, ends_at: entry.endsAt, all_day: entry.allDay, note: entry.note.trim() })
    .select("id, starts_at, ends_at, all_day, note")
    .single();
  if (error) throw error;
  return timeOffFrom(data);
};

/** Removes time off: those times open again. */
export const removeTimeOff = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("time_off").delete().eq("id", id);
  if (error) throw error;
};
