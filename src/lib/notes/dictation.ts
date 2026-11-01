import type { WritingLanguage } from "@/types";

/** The speech recogniser's language for each writing language. */
export const SPEECH_LANG: Record<WritingLanguage, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };

/**
 * Punctuation said aloud, per language ("full stop", "पूर्ण विराम",
 * "पूर्णविराम"…), and "new line". Hindi ends sentences with "।", Marathi and
 * English with ".".
 */
const SPOKEN: Record<WritingLanguage, [RegExp, string][]> = {
  en: [
    [/\s*\b(?:new paragraph)\b\s*/gi, "\n\n"],
    [/\s*\b(?:new line|next line)\b\s*/gi, "\n"],
    [/\s*\b(?:full stop|period)\b/gi, "."],
    [/\s*\bcomma\b/gi, ","],
    [/\s*\bquestion mark\b/gi, "?"],
    [/\s*\bexclamation mark\b/gi, "!"],
  ],
  hi: [
    [/\s*(?:नया पैराग्राफ)\s*/g, "\n\n"],
    [/\s*(?:नई लाइन|नई पंक्ति|अगली लाइन)\s*/g, "\n"],
    [/\s*(?:पूर्ण विराम|पूर्णविराम|फुल स्टॉप)/g, "।"],
    [/\s*(?:अल्पविराम|कॉमा)/g, ","],
    [/\s*(?:प्रश्नचिह्न|प्रश्न चिह्न|क्वेश्चन मार्क)/g, "?"],
  ],
  mr: [
    [/\s*(?:नवीन परिच्छेद)\s*/g, "\n\n"],
    [/\s*(?:नवीन ओळ|पुढची ओळ|नवी ओळ)\s*/g, "\n"],
    [/\s*(?:पूर्णविराम|पूर्ण विराम|फुल स्टॉप)/g, "."],
    [/\s*(?:स्वल्पविराम|कॉमा)/g, ","],
    [/\s*(?:प्रश्नचिन्ह|प्रश्न चिन्ह|क्वेश्चन मार्क)/g, "?"],
  ],
};

/** What was said, as text: spoken punctuation applied, English sentences starting with a capital. */
export const spokenText = (transcript: string, language: WritingLanguage): string => {
  let text = transcript.trim();
  for (const [pattern, mark] of SPOKEN[language]) text = text.replace(pattern, mark);
  text = text.replace(/[ \t]+([.,?!।])/g, "$1").replace(/([.,?!।])(?=[^\s\d.,?!।])/g, "$1 ");
  if (language === "en") text = text.replace(/(^|[.?!]\s+|\n)([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
  return text;
};

/**
 * What to insert at the cursor for `text`, given the character before it: a
 * space between words, and a capital to start an English sentence.
 */
export const joinDictated = (text: string, before: string, language: WritingLanguage): string => {
  if (!text) return "";
  const atStart = !before || /\n$/.test(before);
  const sentenceEnded = atStart || /[.?!।]\s*$/.test(before);
  let out = text;
  if (language === "en" && sentenceEnded) out = out.replace(/^[a-z]/, (letter) => letter.toUpperCase());
  const needsSpace = !atStart && !/\s$/.test(before) && !/^[\s.,?!।]/.test(out);
  return (needsSpace ? " " : "") + out;
};
