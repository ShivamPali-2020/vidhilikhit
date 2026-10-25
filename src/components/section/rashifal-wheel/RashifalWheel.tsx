import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { buildRashifal } from "@/lib/astro/rashifal-build";
import { summarize } from "@/lib/astro/rashifal-summary";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { RashifalWheelContent, SectionProps } from "@/types";
import { RashifalWheelViewLazy } from "./RashifalWheelView.lazy";

/** Home page Rashifal: today's and tomorrow's readings for every rashi on a turning wheel. */
export async function RashifalWheel({ id, content, locale }: SectionProps<RashifalWheelContent>) {
  const [names, dict, today, tomorrow] = await Promise.all([
    getAstroNames(locale),
    getDictionary(locale),
    buildRashifal("today", locale),
    buildRashifal("tomorrow", locale),
  ]);
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 overflow-hidden py-20 md:py-24">
      <Container>
        <SectionHeading
          id={`${id}-title`}
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
        />
        <div className="mt-12">
          <RashifalWheelViewLazy
            today={today.map(summarize)}
            tomorrow={tomorrow.map(summarize)}
            names={names}
            labels={dict.horoscope}
            locale={locale}
            cta={content.cta}
          />
        </div>
      </Container>
    </section>
  );
}
