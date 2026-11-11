/**
 * How the Consultations page splits into bands (docs/sections → consultations):
 * single consultations first, then combos, then subscription plans. Each band
 * shows only when it has something; the "Single consultations" heading shows
 * only when another band sits beside it (on its own, the singles need no label).
 * Pure, so the component and its test agree.
 */

/** How many items each band has. */
export type SectionCounts = { singles: number; combos: number; plans: number };

/** Which bands and headings the Consultations page shows. */
export type SectionLayout = {
  showSingles: boolean;
  showCombos: boolean;
  showPlans: boolean;
  /** Label the singles band "Single consultations" (only when another band is beside it). */
  labelSingles: boolean;
};

/** Which bands show, and whether the singles band needs its heading. */
export const sectionLayout = (counts: SectionCounts): SectionLayout => {
  const others = (counts.combos > 0 ? 1 : 0) + (counts.plans > 0 ? 1 : 0);
  return {
    showSingles: counts.singles > 0,
    showCombos: counts.combos > 0,
    showPlans: counts.plans > 0,
    labelSingles: counts.singles > 0 && others > 0,
  };
};
