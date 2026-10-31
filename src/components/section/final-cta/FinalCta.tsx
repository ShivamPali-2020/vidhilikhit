import { MessageCircle } from "lucide-react";
import { LotusConstellation } from "@/components/common/art/LotusConstellation";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { Reveal } from "@/components/common/motion/Reveal";
import { StarField } from "@/components/common/StarField";
import { whatsappHref } from "@/lib/booking";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { FinalCtaContent, SectionProps } from "@/types";

const bandButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-base font-medium transition duration-300 hover:-translate-y-0.5 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 focus-visible:ring-offset-brand-indigo";

/**
 * Closing call to action on a night-sky band (indigo in both themes) where
 * stars join into a lotus. Book + WhatsApp buttons.
 */
export async function FinalCta({ id, content, locale }: SectionProps<FinalCtaContent>) {
  const dict = await getDictionary(locale);

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 px-4 py-16 sm:px-6 md:py-24">
      <div className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-brand-indigo px-6 py-16 text-brand-ivory ring-1 ring-brand-gold/20 md:px-16 md:py-20">
        <StarField className="-z-10 [&>span]:bg-brand-ivory/70" />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 top-1/2 -z-10 size-[28rem] -translate-y-1/2 rounded-full bg-brand-gold/15 blur-3xl"
        />
        <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
          <Reveal>
            {content.eyebrow ? <p className="text-sm font-semibold text-brand-gold">{content.eyebrow}</p> : null}
            <h2 id={`${id}-title`} className="mt-3 text-balance font-display text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
              {content.title}
            </h2>
            <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-brand-lavender">{content.subtitle}</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <LocalizedLink
                href={content.primaryCta.href}
                locale={locale}
                className={`${bandButton} bg-brand-gold text-brand-indigo shadow-[0_12px_40px_-12px_theme(colors.brand.gold)]`}
              >
                {content.primaryCta.label}
              </LocalizedLink>
              <a
                href={whatsappHref(dict.booking.general)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${bandButton} border border-brand-ivory/30 text-brand-ivory hover:border-brand-ivory/60`}
              >
                <MessageCircle className="size-5" aria-hidden />
                {content.whatsappLabel}
              </a>
            </div>
          </Reveal>
          <LotusConstellation className="mx-auto w-full max-w-sm text-brand-gold" />
        </div>
      </div>
    </section>
  );
}
