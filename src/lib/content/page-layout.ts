import type { SectionConfig } from "../../types/section.ts";

/**
 * A page's section order and visibility from the dashboard (content store key
 * `layout:<page>`), laid over its `src/config/pages/<page>.config.ts`. Only
 * sections the page already has can be moved or hidden; unknown ids are
 * ignored, and sections not mentioned keep their place after the listed ones.
 */

/** The `layout:<page>` document. */
export type PageLayoutDoc = {
  /** Section ids in display order. */
  order?: string[];
  /** Section ids not shown. */
  hidden?: string[];
};

const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** The page's sections with the saved order and visibility applied. */
export const applyLayout = (sections: readonly SectionConfig[], raw: unknown): SectionConfig[] => {
  const doc = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const order = ids(doc.order);
  const hidden = new Set(ids(doc.hidden));
  const rank = (section: SectionConfig, index: number) => {
    const at = order.indexOf(section.id);
    return at === -1 ? order.length + index : at;
  };
  return sections
    .map((section, index) => ({ section, rank: rank(section, index) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ section }) => (hidden.has(section.id) ? { ...section, enabled: false } : section));
};
