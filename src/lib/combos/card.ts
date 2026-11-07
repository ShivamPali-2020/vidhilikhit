import type { ComboCardInfo } from "@/components/section/consultations/types";
import { fillTemplate, formatInr } from "@/lib/format";
import type { ComboConfig, Locale, UiDictionary } from "@/types";
import { comboSaving, wordsIn } from "./combo";

/** What a combo's card shows besides a consultation's, in one language (`ui.json` → `services.combo`). */
export const comboCardInfo = (combo: ComboConfig, priceInr: number, locale: Locale, labels: UiDictionary["services"]["combo"]): ComboCardInfo => {
  const saving = comboSaving(combo, priceInr);
  return {
    consultations: fillTemplate(labels.consultations, { count: combo.consultations }),
    worth: saving > 0 ? fillTemplate(labels.worth, { worth: formatInr(combo.worthInr ?? 0, locale) }) : null,
    save: saving > 0 ? fillTemplate(labels.save, { amount: formatInr(saving, locale) }) : null,
    ribbon: wordsIn(combo.ribbon, locale) || null,
  };
};
