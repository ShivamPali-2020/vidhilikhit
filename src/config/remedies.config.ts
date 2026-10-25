import type { RemedyConfig } from "@/types";

/**
 * The six remedy traditions (they replace the old site's "Readings" page), in
 * display order, each linked to the consultation where Siddhesh prescribes it.
 * Text lives in `src/content/<lang>/remedies.json`.
 */
export const remediesConfig = [
  { id: "yantra", relatedService: "vastu-shastra-consultation" },
  { id: "mantra", relatedService: "basic-birth-chart-readings" },
  { id: "gemology", relatedService: "gemstone-suggestions" },
  { id: "vedic", relatedService: "prasna-analysis" },
  { id: "self-alignment", relatedService: "complete-birth-chart-readings" },
  { id: "tantra", relatedService: "complete-birth-chart-readings" },
] as const satisfies readonly RemedyConfig[];
