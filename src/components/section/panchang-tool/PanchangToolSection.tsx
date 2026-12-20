import { Container } from "@/components/common/Container";
import { astroConfig } from "@/config/astro.config";
import { calculatePanchang } from "@/lib/astro/panchang";
import { localDateKey } from "@/lib/astro/time";
import { toolBooking } from "@/lib/catalog/tool-booking";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { PanchangToolContent, SectionProps } from "@/types";
import { PanchangToolLazy } from "./PanchangTool.lazy";

/**
 * Panchang section. Calculates the build day's panchang for the default place
 * (Pusad) on the server so the page ships with real content; the tool updates
 * it in the browser.
 */
export async function PanchangToolSection({ id, content, locale }: SectionProps<PanchangToolContent>) {
  const [names, dict] = await Promise.all([getAstroNames(locale), getDictionary(locale)]);
  const place = astroConfig.defaultPlace;
  const initial = calculatePanchang(localDateKey(new Date(), place.timeZone), place);
  return (
    <section id={id} className="scroll-mt-24 py-12 md:py-16">
      <Container>
        <PanchangToolLazy content={content} initial={initial} names={names} labels={dict.tools} locale={locale} booking={toolBooking(content.cta.href, locale, dict)} />
      </Container>
    </section>
  );
}
