import { Container } from "@/components/common/Container";
import { toolBooking } from "@/lib/catalog/tool-booking";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { MilanToolContent, SectionProps } from "@/types";
import { MilanToolLazy } from "./MilanTool.lazy";

/** Kundli Milan section: loads names and labels at build time for the interactive tool. */
export async function MilanToolSection({ id, content, locale }: SectionProps<MilanToolContent>) {
  const [names, dict] = await Promise.all([getAstroNames(locale), getDictionary(locale)]);
  return (
    <section id={id} className="scroll-mt-24 py-12 md:py-16">
      <Container>
        <MilanToolLazy content={content} names={names} labels={dict.tools} locale={locale} booking={toolBooking(content.cta.href, locale, dict)} />
      </Container>
    </section>
  );
}
