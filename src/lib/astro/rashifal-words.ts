import { formatDayMonth, formatList } from "@/lib/format";
import type { AstroNames, Locale, RashifalTemplates } from "@/types";
import type { RashifalWords } from "./rashifal";

/** Everything the Rashifal generator needs to write in one language. */
export const rashifalWords = (locale: Locale, names: AstroNames, templates: RashifalTemplates): RashifalWords => ({
  names,
  templates,
  formatDay: (date) => formatDayMonth(date, locale),
  formatList: (items) => formatList(items, locale),
});
