import { z } from "zod";
import { getSectionDefinition } from "@/components/section/registry";
import type { Locale, SectionConfig } from "@/types";

type SectionRendererProps = {
  /** The page's sections in display order (from `src/config/pages/*.config.ts`). */
  sections: readonly SectionConfig[];
  /** Content keyed by section id (from `src/content/<lang>/<page>.json` → `sections`). */
  content: Record<string, unknown>;
  locale: Locale;
};

/**
 * Turns a page config into rendered sections: looks up each section type in the
 * registry, validates its content against that section's schema, and renders it.
 *
 * Invalid content throws, which fails the build - broken content never ships.
 * Has no server-only code, so the dashboard can reuse it for live previews.
 */
export function SectionRenderer({ sections, content, locale }: SectionRendererProps) {
  return sections
    .filter((section) => section.enabled)
    .map((section) => {
      const definition = getSectionDefinition(section.type);
      const parsed = definition.schema.safeParse(content[section.id]);
      if (!parsed.success) {
        throw new Error(
          `Section "${section.id}" (${section.type}) has invalid content:\n${z.prettifyError(parsed.error)}`,
        );
      }
      const variant = section.variant ?? definition.variants[0];
      if (!definition.variants.includes(variant)) {
        throw new Error(
          `Section "${section.id}" uses unknown variant "${variant}". Allowed: ${definition.variants.join(", ")}`,
        );
      }
      const Component = definition.component;
      return (
        <Component key={section.id} id={section.id} content={parsed.data} variant={variant} locale={locale} />
      );
    });
}
