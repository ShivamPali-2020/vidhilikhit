import { grahaOf, signLord } from "@/lib/astro/zodiac";
import { at } from "@/lib/utils/at";
import type { AstroNames, KootaId, Kundli } from "@/types";

/** What each koota compares, for one person (shown beside the points on screen and in the PDF). */
export const kootaValue = (id: KootaId, kundli: Kundli, names: AstroNames): string => {
  const moon = grahaOf(kundli.planets, "moon");
  const { attributes } = kundli;
  switch (id) {
    case "varna":
      return at(names.varnas, attributes.varna);
    case "vashya":
      return at(names.vashyas, attributes.vashya);
    case "tara":
      return at(names.nakshatras, moon.nakshatra.index);
    case "yoni":
      return at(names.yonis, attributes.yoni);
    case "maitri":
      return names.grahas[signLord(moon.rashi)].name;
    case "gana":
      return at(names.ganas, attributes.gana);
    case "bhakoot":
      return at(names.rashis, moon.rashi).name;
    case "nadi":
      return at(names.nadis, attributes.nadi);
  }
};
