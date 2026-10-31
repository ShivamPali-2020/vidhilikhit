import type { Locale, RashifalPeriod, RashifalReading } from "../../types";

/**
 * Siddhesh's own Rashifal (`public.rashifal_overrides`): for a rashi, period
 * and language, his words replace the generated paragraphs; the meters and
 * lucky colour and number stay. Pure, so the build, the browser and the
 * dashboard's preview share it.
 */

/** One written reading as stored. */
export type RashifalOverride = { period: "daily" | "weekly" | "monthly"; period_key: string; rashi: number; lang: Locale; text: string };

/** How overrides are kept for each reading period ("today" and "tomorrow" are days). */
export const overridePeriod = (period: RashifalPeriod): RashifalOverride["period"] =>
  period === "weekly" ? "weekly" : period === "monthly" ? "monthly" : "daily";

/** Written text as paragraphs (blank lines between them). */
export const overrideParagraphs = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

/** The readings with Siddhesh's words where he has written them for this period and language. */
export const applyOverrides = (readings: RashifalReading[], overrides: readonly RashifalOverride[], locale: Locale): RashifalReading[] =>
  readings.map((reading) => {
    const own = overrides.find(
      (item) => item.lang === locale && item.rashi === reading.rashi && item.period === overridePeriod(reading.period) && item.period_key === reading.key,
    );
    const paragraphs = own ? overrideParagraphs(own.text) : [];
    return paragraphs.length > 0 ? { ...reading, paragraphs } : reading;
  });

/**
 * The overrides for one period key and language, straight from Supabase's
 * REST API with the public key (no client library on the page). Empty when
 * Supabase isn't set up or can't be reached.
 */
export const fetchOverrides = async (
  supabase: { url: string; key: string },
  period: RashifalPeriod,
  key: string,
  locale: Locale,
): Promise<RashifalOverride[]> => {
  if (!supabase.url || !supabase.key) return [];
  const query = new URLSearchParams({
    select: "period,period_key,rashi,lang,text",
    period: `eq.${overridePeriod(period)}`,
    period_key: `eq.${key}`,
    lang: `eq.${locale}`,
  });
  try {
    const response = await fetch(`${supabase.url}/rest/v1/rashifal_overrides?${query}`, { headers: { apikey: supabase.key, Authorization: `Bearer ${supabase.key}` } });
    return response.ok ? ((await response.json()) as RashifalOverride[]) : [];
  } catch {
    return [];
  }
};
