import type { RashifalPeriod } from "@/types";
import { addDays, localDateKey, weekdayOf } from "./time";

/**
 * Which dates a Rashifal period covers. Kept apart from the generator so
 * pages can tell whether their baked-in reading is out of date without
 * loading the astronomy engine.
 */

/** Local dates a period covers, from a reference "today". */
export const periodRange = (period: RashifalPeriod, today: string): { key: string; start: string; end: string } => {
  switch (period) {
    case "today":
      return { key: today, start: today, end: today };
    case "tomorrow": {
      const tomorrow = addDays(today, 1);
      return { key: tomorrow, start: tomorrow, end: tomorrow };
    }
    case "weekly": {
      // Monday to Sunday.
      const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
      return { key: monday, start: monday, end: addDays(monday, 6) };
    }
    case "monthly": {
      const [year = 0, month = 1] = today.split("-").map(Number);
      const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const prefix = today.slice(0, 7);
      return { key: prefix, start: `${prefix}-01`, end: `${prefix}-${String(last).padStart(2, "0")}` };
    }
  }
};

/** The local date in the site's time zone right now. */
export const todayIn = (timeZone: string, now = new Date()): string => localDateKey(now, timeZone);
