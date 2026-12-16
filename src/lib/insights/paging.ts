/**
 * The foot of a list that loads itself as it's scrolled (Insights' lists
 * behind a number, docs/dashboard/SKILL.md → Insights → Every number opens
 * its list). Pure, so it's tested.
 *
 * - `auto`: more to load, and nothing in the way: the next page loads when
 *   the foot comes near (the button is there too, for keyboards).
 * - `busy`: a page is loading.
 * - `failed`: the last page didn't come: no more loading by itself until
 *   Try again, so a lost connection doesn't ask over and over.
 * - `end`: everything is shown, and there was more than one page ("That's all").
 * - `none`: it all fitted on the first page.
 */
export type ListFoot = "auto" | "busy" | "failed" | "end" | "none";

export const listFoot = (shown: number, total: number, more: "idle" | "busy" | "failed", page: number): ListFoot => {
  if (shown < total) return more === "idle" ? "auto" : more;
  return shown > page ? "end" : "none";
};
