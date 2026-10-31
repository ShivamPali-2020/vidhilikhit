import { getSupabase } from "@/lib/supabase/client";
import type { Locale, WrittenReading } from "@/types";

/**
 * Siddhesh's own Rashifal (`public.rashifal_overrides`), read and written
 * straight to Supabase (admins write, under row-level security). The website
 * fetches them on every visit, so a saved reading shows at once, no publish
 * needed. Every function throws on an error.
 */

type Row = { id: string; period: WrittenReading["period"]; period_key: string; rashi: number; lang: Locale; text: string; updated_at: string };

const COLUMNS = "id, period, period_key, rashi, lang, text, updated_at";

const readingFrom = (row: Row): WrittenReading => ({
  id: row.id,
  period: row.period,
  periodKey: row.period_key,
  rashi: row.rashi,
  lang: row.lang,
  text: row.text,
  updatedAt: row.updated_at,
});

/** The readings written for one period (every rashi and language). */
export const loadWrittenReadings = async (period: WrittenReading["period"], periodKey: string): Promise<WrittenReading[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.from("rashifal_overrides").select(COLUMNS).eq("period", period).eq("period_key", periodKey);
  if (error) throw error;
  return (data ?? []).map(readingFrom);
};

/**
 * Saves a reading: changes the text of the one already written for this
 * rashi, period and language, or adds it. (Only the text can change, so this
 * isn't an upsert.)
 */
export const saveWrittenReading = async (
  reading: Pick<WrittenReading, "period" | "periodKey" | "rashi" | "lang" | "text">,
  existing: Pick<WrittenReading, "id"> | null,
): Promise<WrittenReading> => {
  const supabase = await getSupabase();
  const text = reading.text.trim();
  if (existing) {
    const { data, error } = await supabase.from("rashifal_overrides").update({ text }).eq("id", existing.id).select(COLUMNS).single();
    if (error) throw error;
    return readingFrom(data);
  }
  const { data, error } = await supabase
    .from("rashifal_overrides")
    .insert({ period: reading.period, period_key: reading.periodKey, rashi: reading.rashi, lang: reading.lang, text })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return readingFrom(data);
};

/** Removes a written reading (the calculated one shows again). */
export const removeWrittenReading = async (id: string): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.from("rashifal_overrides").delete().eq("id", id);
  if (error) throw error;
};
