/**
 * Pages whose words change with the day (docs/seo/SKILL.md → Fresh every day):
 * today's and tomorrow's Rashifal, the Rashifal hub and the Panchang daily;
 * the weekly readings on Mondays and the monthly ones on the 1st. The daily
 * rebuild makes them again, the sitemap dates them and IndexNow is told about
 * them. Shared with the backend (`supabase/functions/_shared/site-refresh.ts`),
 * so it imports nothing.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The date in India (`YYYY-MM-DD`) at an instant. */
export const istDay = (instant: number): string => new Date(instant + IST_OFFSET_MS).toISOString().slice(0, 10);

/** Minutes since midnight in India at an instant. */
export const istMinutes = (instant: number): number => {
  const local = new Date(instant + IST_OFFSET_MS);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};

/** The daily rebuild starts at 00:05 India time, so the new day's readings are live a few minutes later. */
export const DAILY_REBUILD_MINUTE = 5;

/**
 * Whether the daily rebuild is due: it's past 00:05 India time and the last
 * one (if any) was on an earlier Indian day.
 */
export const dailyRebuildDue = (now: number, lastRebuild: string | null): boolean =>
  istMinutes(now) >= DAILY_REBUILD_MINUTE && (lastRebuild === null || istDay(Date.parse(lastRebuild)) < istDay(now));

const DAILY = /^\/[a-z]{2}\/(?:horoscope\/(?:today|tomorrow)\/[a-z]+\/|horoscope\/|panchang\/)$/;
const WEEKLY = /^\/[a-z]{2}\/horoscope\/weekly\/[a-z]+\/$/;
const MONTHLY = /^\/[a-z]{2}\/horoscope\/monthly\/[a-z]+\/$/;

const isMonday = (day: string): boolean => new Date(`${day}T00:00:00Z`).getUTCDay() === 1;

/** Of a site's page URLs (the sitemap's), those whose words changed on an Indian day. */
export const freshUrls = (urls: readonly string[], day: string): string[] =>
  urls.filter((url) => {
    const path = URL.parse(url)?.pathname ?? "";
    return DAILY.test(path) || (isMonday(day) && WEEKLY.test(path)) || (day.endsWith("-01") && MONTHLY.test(path));
  });

/** The page URLs in a `sitemap.xml`. */
export const sitemapUrls = (xml: string): string[] =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => (match[1] ?? "").replace(/&amp;/g, "&").trim()).filter(Boolean);

const addDay = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * The sitemap's `lastmod` for a language-free page path built on an Indian
 * day: the day itself for the daily pages, the week's Monday for weekly
 * readings, the month's 1st for monthly ones; none for the rest.
 */
export const freshLastModified = (path: string, day: string): string | undefined => {
  const withLocale = `/xx${path}`;
  if (DAILY.test(withLocale)) return day;
  if (WEEKLY.test(withLocale)) return addDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  if (MONTHLY.test(withLocale)) return `${day.slice(0, 7)}-01`;
  return undefined;
};
