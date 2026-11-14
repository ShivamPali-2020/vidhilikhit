import type { ComboCardInfo } from "@/components/section/consultations/types";
import { fillTemplate, formatInr } from "@/lib/format";
import type { ComboConfig, Locale, UiDictionary } from "@/types";
import { comboSaving, wordsIn } from "./combo";

/**
 * What a combo's card shows besides a consultation's, in one language
 * (`ui.json` → `services.combo`). `partNames` are the names of the single
 * consultations it covers (its `parts`), in this language.
 */
export const comboCardInfo = (
  combo: ComboConfig,
  priceInr: number,
  locale: Locale,
  labels: UiDictionary["services"]["combo"],
  partNames: readonly string[] = [],
): ComboCardInfo => {
  const saving = comboSaving(combo, priceInr);
  return {
    count: combo.consultations,
    consultations: fillTemplate(labels.consultations, { count: combo.consultations }),
    inOne: fillTemplate(labels.inOne, { count: combo.consultations }),
    worthInr: saving > 0 ? (combo.worthInr ?? null) : null,
    worth: saving > 0 ? fillTemplate(labels.worth, { worth: formatInr(combo.worthInr ?? 0, locale) }) : null,
    save: saving > 0 ? fillTemplate(labels.save, { amount: formatInr(saving, locale) }) : null,
    ribbon: wordsIn(combo.ribbon, locale) || null,
    parts: [...partNames],
  };
};

/** The names of a combo's parts, from the consultations shown (unknown, hidden or combo slugs are left out). */
export const partNamesOf = (combo: ComboConfig, services: readonly { slug: string; name: string; combo?: unknown }[]): string[] =>
  (combo.parts ?? []).flatMap((slug) => {
    const part = services.find((service) => service.slug === slug && !service.combo);
    return part ? [part.name] : [];
  });
