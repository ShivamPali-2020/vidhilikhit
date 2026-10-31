import { cn } from "@/lib/utils/cn";

/**
 * Line drawings of the twelve zodiac glyphs (Aries … Pisces) on a 24-unit
 * grid, drawn with `currentColor`. Our own SVGs rather than the Unicode
 * symbols, which many phones show as coloured emoji.
 */
const GLYPHS: string[] = [
  // Aries: ram's horns on a stem.
  "M12 21V9M12 9C12 5.5 10 3 7 3S3 5 3 7.5 4.5 11 6.5 11M12 9c0-3.5 2-6 5-6s4 2 4 4.5-1.5 3.5-3.5 3.5",
  // Taurus: head and horns.
  "M17 15a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM4 3c0 4 3.6 7 8 7s8-3 8-7",
  // Gemini: the twins.
  "M5 4c4.3 1.3 9.7 1.3 14 0M5 20c4.3-1.3 9.7-1.3 14 0M9 4.7v14.6M15 4.7v14.6",
  // Cancer: two claws.
  "M20 8.5C18 6 15.5 5 12 5 7.5 5 4 7 4 10M9 10.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M4 15.5C6 18 8.5 19 12 19c4.5 0 8-2 8-5M20 13.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  // Leo: mane and tail.
  "M10 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM10 15c0-3-1-5-1-8a4 4 0 0 1 8 0c0 4-3 6-3 10a3 3 0 0 0 6 0",
  // Virgo.
  "M3 6c1.5 0 2.5 1 2.5 3v11M5.5 9c0-2 1.3-3 2.8-3S11 7 11 9v11M11 9c0-2 1.3-3 2.8-3s2.7 1 2.7 3v6.5c0 2.5 1.5 4.5 4 4.5M16.5 13c2.5 0 4 1.5 4 3.5S18.5 21 15 21",
  // Libra: the scales.
  "M3 20h18M3 15.5h5.5a4.5 4.5 0 1 1 7 0H21",
  // Scorpio: with the sting.
  "M3 6c1.5 0 2.5 1 2.5 3v11M5.5 9c0-2 1.3-3 2.8-3S11 7 11 9v11M11 9c0-2 1.3-3 2.8-3s2.7 1 2.7 3v9.5l3.5 1.5M20 17.5l.5 3.5-3.5.5",
  // Sagittarius: the archer's arrow.
  "M4 20 20 4M12.5 4H20v7.5M7 11.5l5.5 5.5",
  // Capricorn.
  "M3 5c2 0 3 1.5 3 4v10M6 9c0-3 1.5-5 3.5-5S13 6 13 9v7.5c0 2.5 1.8 4.5 4 4.5a3 3 0 1 0 0-6c-2 0-3.5 2-4 4.5",
  // Aquarius: waves of water.
  "M3 10l3-2.5L9 10l3-2.5 3 2.5 3-2.5 3 2.5M3 16.5 6 14l3 2.5 3-2.5 3 2.5 3-2.5 3 2.5",
  // Pisces: two fish.
  "M5 3c3 3 4.5 6 4.5 9S8 18 5 21M19 3c-3 3-4.5 6-4.5 9s1.5 6 4.5 9M7 12h10",
];

type RashiGlyphProps = { rashi: number; className?: string };

/** Glyph of a rashi (0 = Mesh). Decorative: give the name in text beside it. */
export function RashiGlyph({ rashi, className }: RashiGlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <path d={GLYPHS[rashi]} />
    </svg>
  );
}
