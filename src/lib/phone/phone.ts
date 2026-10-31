import { siteConfig } from "@/config/site.config";
import type { PhoneCountry, PhoneDraft } from "@/types";
import { PHONE_COUNTRIES } from "./countries";

/**
 * Phone numbers with a country code. The field keeps the country and the
 * number apart while editing (`PhoneDraft`); the account saves the
 * international form, "+919876543210".
 */

const BY_ISO = new Map(PHONE_COUNTRIES.map((country) => [country[0], country]));

const digitsOf = (text: string): string => text.replace(/\D/g, "");

/** The country for an ISO code (the default country for an unknown one). */
export const phoneCountry = (iso: string): PhoneCountry => {
  const country = BY_ISO.get(iso) ?? BY_ISO.get(siteConfig.phoneCountries.default);
  if (!country) throw new RangeError(`No phone country ${iso}`);
  return country;
};

/** "IN" → 🇮🇳 (two regional-indicator letters; some Windows fonts show them as letters). */
export const flagOf = (iso: string): string =>
  String.fromCodePoint(...[...iso.toUpperCase()].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));

/** "9876543210" → "98765 43210" for India, as people write it there; other numbers stay as they are. */
const formatNumber = (iso: string, digits: string): string =>
  iso === "IN" && digits.length === 10 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;

/** An empty field, on the default country. */
export const emptyPhone = (): PhoneDraft => ({ country: siteConfig.phoneCountries.default, number: "" });

/**
 * Text that starts with a country code ("+44 7700 900123", "0044…") → that
 * country and the rest of the number; null otherwise. Calling codes never
 * start with another code, so the first match is the only one. A shared code
 * (+1, +7…) keeps `preferred` when it matches, else takes the main country.
 */
export const splitInternational = (text: string, preferred?: string): PhoneDraft | null => {
  const trimmed = text.trim();
  if (!/^(\+|00)/.test(trimmed)) return null;
  const digits = digitsOf(trimmed.startsWith("+") ? trimmed : trimmed.slice(2));
  for (let size = 1; size <= Math.min(3, digits.length); size += 1) {
    const code = digits.slice(0, size);
    const matches = PHONE_COUNTRIES.filter((country) => country[1] === code);
    const match = matches.find((country) => country[0] === preferred) ?? matches[0];
    if (match) return { country: match[0], number: digits.slice(size) };
  }
  return null;
};

/** The number's own digits: without a trunk "0" typed in front, or the country code typed again. */
const nationalDigits = ([, code, trunk, lengths]: PhoneCountry, number: string): string => {
  const digits = digitsOf(number);
  const fits = (candidate: string) => lengths.includes(candidate.length);
  if (fits(digits)) return digits;
  if (trunk && digits.startsWith(trunk) && fits(digits.slice(trunk.length))) return digits.slice(trunk.length);
  if (digits.startsWith(code) && fits(digits.slice(code.length))) return digits.slice(code.length);
  return digits;
};

/**
 * What to save: "" when the field is empty, "+<code><number>" when the number
 * has the right length for its country, null when it doesn't (the field then
 * asks to check it).
 */
export const completePhone = (draft: PhoneDraft): string | null => {
  if (!digitsOf(draft.number)) return "";
  const country = phoneCountry(draft.country);
  const digits = nationalDigits(country, draft.number);
  return country[3].includes(digits.length) ? `+${country[1]}${digits}` : null;
};

/** The field's value for a saved number ("+919876543210", or an older one saved without a code). */
export const phoneDraft = (saved: string): PhoneDraft => {
  const split = splitInternational(saved);
  if (split) return { country: split.country, number: formatNumber(split.country, split.number) };
  return { country: siteConfig.phoneCountries.default, number: saved.trim() };
};

/** How many digits a mobile number has in a country: "10", or "9–10". */
export const digitsHint = (iso: string): string => {
  const lengths = phoneCountry(iso)[3];
  const min = Math.min(...lengths);
  const max = Math.max(...lengths);
  return min === max ? String(min) : `${min}–${max}`;
};
