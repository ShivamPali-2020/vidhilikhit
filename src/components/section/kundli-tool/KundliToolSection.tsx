import { Container } from "@/components/common/Container";
import { toolBooking } from "@/lib/catalog/tool-booking";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { KundliToolContent, SectionProps } from "@/types";
import { KundliToolLazy } from "./KundliTool.lazy";

/**
 * Janam Kundli tool section. Loads the astrology names and tool labels at
 * build time and hands them to the interactive tool.
 */
export async function KundliToolSection({ id, content, locale }: SectionProps<KundliToolContent>) {
  const [names, dict] = await Promise.all([getAstroNames(locale), getDictionary(locale)]);
  return (
    <section id={id} className="scroll-mt-24 py-12 md:py-16">
      <Container>
        <KundliToolLazy content={content} names={names} labels={dict.tools} locale={locale} booking={toolBooking(content.cta.href, locale, dict)} />
      </Container>
    </section>
  );
}
