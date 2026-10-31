import { z } from "zod";
import { isValidTimeZone } from "@/lib/astro/time";
import type { BirthDetails, Json } from "@/types";

/**
 * Birth details stored as JSON (a profile's own details, a saved kundli):
 * the same `{ name, date, time, place }` shape the tools and share links use.
 * Checked on the way out of the database too, so an odd row can't break a page.
 */
export const birthDetailsSchema = z.object({
  name: z.string().max(80).default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  place: z.object({
    name: z.string().max(160),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    timeZone: z.string().refine(isValidTimeZone),
  }),
});

/** The birth details in `value`, or null when it isn't a valid set. */
export const birthFromJson = (value: Json | null | undefined): BirthDetails | null => {
  const result = birthDetailsSchema.safeParse(value);
  return result.success ? result.data : null;
};

/** Birth details as a plain JSON object for a `jsonb` column. */
export const birthToJson = (birth: BirthDetails): Json => ({
  name: birth.name,
  date: birth.date,
  time: birth.time,
  place: {
    name: birth.place.name,
    latitude: birth.place.latitude,
    longitude: birth.place.longitude,
    timeZone: birth.place.timeZone,
  },
});
