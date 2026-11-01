import type { WritingLanguage } from "@/types";

/**
 * Typing Hindi or Marathi with English letters ("namaste" → "नमस्ते"):
 * suggestions from Google's input tools (free, no key; the same service as
 * Google Input Tools). It isn't an official API, so when it can't be reached
 * the word simply stays as typed.
 */

const ENDPOINT = "https://inputtools.google.com/request";
const CODES: Partial<Record<WritingLanguage, string>> = { hi: "hi-t-i0-und", mr: "mr-t-i0-und" };
const cache = new Map<string, string[]>();

/** A word of English letters (what gets turned into Devanagari). */
export const LATIN_WORD = /^[A-Za-z]+$/;

/** The English-letter word just before `caret` in `text`, if there is one. */
export const latinWordBefore = (text: string, caret: number): { start: number; word: string } | null => {
  const match = /[A-Za-z]+$/.exec(text.slice(0, caret));
  if (!match) return null;
  const start = caret - match[0].length;
  // Part of something else (a link, an email, a code, a {placeholder}): leave it.
  if (start > 0 && /[\d@/:._\\{-]/.test(text[start - 1] ?? "")) return null;
  return { start, word: match[0] };
};

/** Up to five Devanagari spellings of `word`, best first; none when the service can't be reached. */
export const suggestionsFor = async (word: string, language: WritingLanguage, signal?: AbortSignal): Promise<string[]> => {
  const code = CODES[language];
  if (!code || !LATIN_WORD.test(word)) return [];
  const key = `${language}:${word.toLowerCase()}`;
  const known = cache.get(key);
  if (known) return known;
  const params = new URLSearchParams({ text: word.toLowerCase(), itc: code, num: "5", cp: "0", cs: "1", ie: "utf-8", oe: "utf-8", app: "vidhilikhit" });
  try {
    const response = await fetch(`${ENDPOINT}?${params.toString()}`, { signal });
    if (!response.ok) return [];
    const body = (await response.json()) as [string, [string, string[]][]?];
    const list = body[0] === "SUCCESS" ? (body[1]?.[0]?.[1] ?? []).filter((item) => typeof item === "string" && item.trim()) : [];
    if (list.length > 0) cache.set(key, list);
    return list;
  } catch {
    return [];
  }
};

/**
 * Where `word` is now, nearest to where it was (`around`): changing an
 * earlier word to Devanagari can shift later ones by a character or two.
 * English words must stand alone (not part of a longer one). Null when gone.
 */
export const findNear = (text: string, word: string, around: number, span = 60): number | null => {
  const latin = LATIN_WORD.test(word);
  let best: number | null = null;
  for (let at = text.indexOf(word, Math.max(0, around - span)); at >= 0 && at <= around + span; at = text.indexOf(word, at + 1)) {
    const whole = !latin || (!/[A-Za-z]/.test(text[at - 1] ?? "") && !/[A-Za-z]/.test(text[at + word.length] ?? ""));
    if (whole && (best === null || Math.abs(at - around) < Math.abs(best - around))) best = at;
  }
  return best;
};
