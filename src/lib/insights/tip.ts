/**
 * Where an info tip's bubble goes (`InfoTip`, docs/dashboard/SKILL.md →
 * Insights → Every number says how it's counted): centred under its button,
 * kept 8 px inside the window, and above the button when there isn't room
 * below and there's more above. Fixed (window) coordinates. Pure, so it's
 * tested.
 */

export type TipBox = { left: number; top: number; bottom: number; width: number };
export type TipSpot = { left: number; top: number; width: number; above: boolean };

/** The bubble's widest, the gap to its button and the margin kept from the window's edges. */
export const TIP_WIDTH = 288;
const GAP = 8;
const EDGE = 8;
/** Room a bubble needs below before it's put above instead. */
const ROOM = 180;

export const tipSpot = (box: TipBox, view: { width: number; height: number }): TipSpot => {
  const width = Math.min(TIP_WIDTH, view.width - EDGE * 2);
  const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, EDGE), view.width - width - EDGE);
  const below = view.height - box.bottom;
  const above = below < ROOM && box.top > below;
  return { left, top: above ? box.top - GAP : box.bottom + GAP, width, above };
};
