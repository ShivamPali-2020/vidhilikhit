import type { GrahaId } from "@/types";

/**
 * A dot in each graha's traditional colour (`theme.config.ts` → `graha`),
 * used beside planet names in the results. The Moon and Venus are very pale,
 * so every dot also gets a faint ring. Full class names so Tailwind generates them.
 */
export const GRAHA_DOTS: Record<GrahaId | "lagna", string> = {
  lagna: "bg-transparent ring-2 ring-accent-ink",
  sun: "bg-graha-surya ring-1 ring-fg/15",
  moon: "bg-graha-chandra ring-1 ring-fg/25",
  mars: "bg-graha-mangal ring-1 ring-fg/15",
  mercury: "bg-graha-budh ring-1 ring-fg/15",
  jupiter: "bg-graha-guru ring-1 ring-fg/15",
  venus: "bg-graha-shukra ring-1 ring-fg/25",
  saturn: "bg-graha-shani ring-1 ring-fg/15",
  rahu: "bg-graha-rahu ring-1 ring-fg/15",
  ketu: "bg-graha-ketu ring-1 ring-fg/15",
};
