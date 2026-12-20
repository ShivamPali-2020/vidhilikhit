import { ChevronRight } from "lucide-react";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { rashiSlugs } from "@/config/horoscope.config";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { at } from "@/lib/utils/at";
import type { HeroContent, Locale } from "@/types";

const CHIP =
  "flex shrink-0 snap-start items-center gap-1.5 rounded-full border border-border/80 bg-surface/90 px-3 py-2 text-sm font-medium text-fg shadow-sm backdrop-blur transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/**
 * Phones only (hidden from `md`): the twelve rashis as a sideways row right
 * under the hero's buttons, so a visitor who came for their Rashifal finds it
 * on the first screen. Each chip opens that rashi's reading for today; the
 * last goes to the Rashifal page.
 */
export async function HeroRashis({ words, locale }: { words: NonNullable<HeroContent["rashis"]>; locale: Locale }) {
  const names = await getAstroNames(locale);
  return (
    <nav aria-labelledby="hero-rashis" className="mt-6 w-full motion-safe:animate-rise motion-safe:[animation-delay:300ms] md:hidden">
      <p className="flex items-baseline justify-between gap-3 text-left">
        <span id="hero-rashis" className="font-display text-base font-semibold text-fg">
          {words.title}
        </span>
        <span className="text-xs text-muted">{words.hint}</span>
      </p>
      <ul className="-mx-4 mt-2.5 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 sm:scroll-px-6 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
        {names.rashis.map((rashi, index) => (
          <li key={rashi.name}>
            <LocalizedLink href={`/horoscope/today/${at(rashiSlugs, index)}/`} locale={locale} className={CHIP}>
              <RashiGlyph rashi={index} className="size-4 text-accent-ink" />
              {rashi.name}
            </LocalizedLink>
          </li>
        ))}
        <li>
          <LocalizedLink href="/horoscope/" locale={locale} className={`${CHIP} text-accent-ink`}>
            {words.more}
            <ChevronRight className="size-4" aria-hidden />
          </LocalizedLink>
        </li>
      </ul>
    </nav>
  );
}
