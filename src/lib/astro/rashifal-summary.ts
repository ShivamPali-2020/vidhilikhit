import type { LifeArea, RashifalReading, RashifalSummary } from "@/types";

/** The card-sized version of a reading. */
export const summarize = (reading: RashifalReading): RashifalSummary => {
  const { paragraphs, areas, ...rest } = reading;
  return {
    ...rest,
    lead: paragraphs[0] ?? "",
    scores: Object.fromEntries(Object.entries(areas).map(([area, value]) => [area, value.score])) as Record<
      LifeArea,
      number
    >,
  };
};
