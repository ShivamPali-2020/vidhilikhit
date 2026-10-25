import { Container } from "@/components/common/Container";
import { astroConfig } from "@/config/astro.config";
import { calculatePanchang } from "@/lib/astro/panchang";
import { localDateKey } from "@/lib/astro/time";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { SectionProps, SkyTodayContent } from "@/types";
import { SkyTodayStripLazy } from "./SkyTodayStrip.lazy";

/** "Today in the Sky": the day's panchang in one strip, for Siddhesh's town. */
export async function SkyToday({ id, content, locale }: SectionProps<SkyTodayContent>) {
  const [names, dict] = await Promise.all([getAstroNames(locale), getDictionary(locale)]);
  const place = astroConfig.defaultPlace;
  const initial = calculatePanchang(localDateKey(new Date(), place.timeZone), place);
  return (
    <section id={id} className="scroll-mt-24 border-y border-border/60 bg-subtle/60 py-8">
      <Container>
        <SkyTodayStripLazy
          content={content}
          initial={initial}
          names={names}
          labels={dict.tools.panchang}
          locale={locale}
        />
      </Container>
    </section>
  );
}
