import type { GrahaId } from "@/types";

/** A graha drawn in a chart. */
export type ChartPlacement = { id: GrahaId; rashi: number; retrograde: boolean };

/** What both chart styles need to draw a chart. */
export type ChartProps = {
  /** Sign (0–11) of the first house. */
  lagnaRashi: number;
  placements: ChartPlacement[];
  /** Short graha names ("Su", "सू"). */
  short: Record<GrahaId, string>;
  /** Short sign names for the South Indian grid. */
  rashiNames: string[];
  /** Marks for the ascendant and retrograde planets ("Asc", "R"). */
  marks: { lagna: string; retro: string };
  /** Accessible description of the whole chart. */
  label: string;
  /** Text in the middle (South Indian) or under the chart. */
  title?: string;
  /** Fixed colours instead of theme classes (PDF report). */
  palette?: ChartPalette;
  className?: string;
};

/** Graha labels grouped by sign, in traditional order. */
export const bySign = (placements: ChartPlacement[]): Map<number, ChartPlacement[]> => {
  const groups = new Map<number, ChartPlacement[]>();
  for (const placement of placements) groups.set(placement.rashi, [...(groups.get(placement.rashi) ?? []), placement]);
  return groups;
};

/** Splits a house's grahas into lines of at most `perLine`. */
export const lines = <T>(items: T[], perLine: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / perLine) }, (_, i) => items.slice(i * perLine, (i + 1) * perLine));

/** Colour roles inside a chart. */
export type ChartTone = "surface" | "subtle" | "line" | "text" | "muted" | "accent";

/** Explicit colours for each role (the PDF report). */
export type ChartPalette = Record<ChartTone, string>;

const TONE_CLASSES: Record<ChartTone, string> = {
  surface: "text-surface",
  subtle: "text-subtle",
  line: "text-accent-ink/60",
  text: "text-fg",
  muted: "text-muted",
  accent: "text-accent-ink",
};

/**
 * Paint for one part of a chart. On screen: `currentColor` plus a theme class,
 * so charts follow light and dark mode. In the PDF: the palette's colour as a
 * plain attribute, because the PDF renderer ignores CSS on shapes inside an SVG.
 */
export const paint = (palette: ChartPalette | undefined, tone: ChartTone) =>
  palette ? { color: palette[tone], className: undefined } : { color: "currentColor", className: TONE_CLASSES[tone] };
