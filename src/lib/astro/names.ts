import { at } from "@/lib/utils/at";
import type { AstroNames } from "@/types";

/**
 * Display names for engine indexes (tithi 0–29 → "Shukla Panchami", …).
 */

/** Tithi index 0–29 → its name with the paksha ("Shukla Panchami", "Purnima"). */
export const tithiName = (index: number, names: Pick<AstroNames, "tithis" | "purnima" | "amavasya" | "pakshas">): string => {
  const shukla = index < 15;
  const day = index % 15;
  if (day === 14) return shukla ? names.purnima : names.amavasya;
  return `${shukla ? names.pakshas.shukla : names.pakshas.krishna} ${at(names.tithis, day)}`;
};

/** Paksha of a tithi index. */
export const pakshaName = (index: number, names: AstroNames): string =>
  index < 15 ? names.pakshas.shukla : names.pakshas.krishna;

/** Lunar month name, with the adhika prefix when it applies. */
export const monthName = (month: number, adhika: boolean, names: AstroNames): string =>
  adhika ? `${names.adhika} ${at(names.months, month)}` : at(names.months, month);
