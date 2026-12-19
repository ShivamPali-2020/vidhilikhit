import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { ZodiacWheel } from "@/components/common/art/ZodiacWheel";
import { Container } from "@/components/common/Container";
import { Logo } from "@/components/common/logo/Logo";
import { StarField } from "@/components/common/StarField";
import { isFeatureOn } from "@/config/features.config";
import { getDictionary } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils/cn";
import type { HeroContent, SectionProps } from "@/types";
import { HeroApp } from "./HeroApp";
import { HeroGreeting } from "./HeroGreeting";
import { HeroRashis } from "./HeroRashis";
import { QuickKundliCardLazy } from "./QuickKundliCard.lazy";

/** The title with its highlighted words in gold over a hand-drawn brush stroke. */
function HeroTitle({ title, highlight }: { title: string; highlight?: string }) {
  const at = highlight ? title.indexOf(highlight) : -1;
  if (!highlight || at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <span className="relative inline-block whitespace-nowrap text-accent-ink">
        {highlight}
        <svg
          aria-hidden
          viewBox="0 0 300 20"
          preserveAspectRatio="none"
          className="absolute -bottom-[0.12em] left-0 h-[0.28em] w-full text-accent"
        >
          <path
            d="M3 14C60 6 140 3 297 9"
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={1}
            className="motion-safe:animate-draw"
          />
        </svg>
      </span>
      {title.slice(at + highlight.length)}
    </>
  );
}

/**
 * Opening section: brand pill, headline with a gold highlight, calls to
 * action, trust figures and the "Get the app" strip on the left; on the right a turning zodiac wheel
 * (twelve rashis, the nine grahas, the logo mandala) framing the Quick Kundli
 * card.
 *
 * Server Component with CSS-only animation (`animate-rise` entrances, the
 * wheel and orbits), so it shows before JavaScript loads and keeps the page
 * fast. Without the Kundli tool the wheel stands alone as the illustration.
 */
export async function Hero({ id, content, locale }: SectionProps<HeroContent>) {
  const { eyebrow, greeting, title, titleHighlight, subtitle, primaryCta, secondaryCta, stats, rashis, quickKundli, app } = content;
  const card = quickKundli && isFeatureOn("kundli") ? quickKundli : null;
  const dict = card || app ? await getDictionary(locale) : null;

  return (
    // Clip sideways only, so a date picker opened in the card can hang below the section.
    <section id={id} className="relative isolate flex min-h-[84svh] items-center overflow-x-clip pb-14 pt-24 sm:min-h-[88svh] sm:pb-20 sm:pt-28 md:pb-24 md:pt-32">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {/* Dawn glow from the top, and two slow aurora clouds (indigo left, gold right). */}
        <div className="absolute inset-0 bg-[radial-gradient(70%_55%_at_50%_0%,rgb(var(--c-accent)/0.2),transparent_70%)]" />
        <div className="absolute -left-48 top-1/4 size-[30rem] rounded-full bg-brand-indigo/[0.07] blur-3xl motion-safe:animate-float dark:bg-accent/[0.12]" />
        <div className="absolute -right-40 -top-24 size-[36rem] rounded-full bg-accent/20 blur-3xl motion-safe:animate-float motion-safe:[animation-delay:-3s] dark:bg-brand-gold/10" />
        <StarField />
        {/* Fade into the page at the bottom so the next section starts cleanly. */}
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-bg" />
      </div>

      <Container className="grid items-center gap-9 sm:gap-12 lg:grid-cols-[1.08fr_0.92fr] lg:gap-8">
        {/* min-w-0: the phone rashi row scrolls inside the column instead of widening it. */}
        <div className="flex min-w-0 flex-col items-center text-center lg:items-start lg:text-left">
          {eyebrow ? (
            <p className="inline-flex items-center gap-2 rounded-full border border-accent-ink/20 bg-surface/75 py-1 pl-1 pr-3.5 text-xs font-medium text-fg shadow-[0_8px_24px_-16px_rgb(var(--c-primary)/0.5)] backdrop-blur motion-safe:animate-rise sm:gap-2.5 sm:py-1.5 sm:pl-1.5 sm:pr-4 sm:text-sm">
              <span className="grid size-6 place-items-center rounded-full bg-brand-indigo sm:size-7">
                <Logo variant="mark" markClassName="text-brand-gold" className="size-4 sm:size-5" />
              </span>
              <HeroGreeting eyebrow={eyebrow} greeting={greeting} />
            </p>
          ) : null}

          <h1 className="mt-5 max-w-3xl text-balance font-display text-[2.25rem] font-bold leading-[1.1] tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:90ms] sm:mt-7 sm:text-6xl sm:leading-[1.08] lg:text-[4.1rem]">
            <HeroTitle title={title} highlight={titleHighlight} />
          </h1>

          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted motion-safe:animate-rise motion-safe:[animation-delay:180ms] sm:mt-6 sm:text-lg">
            {subtitle}
          </p>

          <div className="mt-6 flex w-full flex-col items-stretch gap-2.5 motion-safe:animate-rise motion-safe:[animation-delay:270ms] sm:mt-9 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
            <ButtonLink href={primaryCta.href} locale={locale} size="lg" className="group">
              {primaryCta.label}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </ButtonLink>
            {secondaryCta ? (
              <ButtonLink href={secondaryCta.href} locale={locale} size="lg" variant="secondary">
                <Sparkles className="size-4 text-accent-ink" aria-hidden />
                {secondaryCta.label}
              </ButtonLink>
            ) : null}
          </div>

          {rashis && isFeatureOn("horoscope") ? <HeroRashis words={rashis} locale={locale} /> : null}

          {stats.length > 0 ? (
            <dl
              className={cn(
                "mt-7 grid w-full max-w-xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border/80 bg-border/80 shadow-[0_20px_50px_-35px_rgb(var(--c-primary)/0.5)] motion-safe:animate-rise motion-safe:[animation-delay:360ms] sm:mt-12 sm:rounded-3xl",
                stats.length > 2 && "sm:grid-cols-4",
              )}
            >
              {stats.map((stat) => (
                <div key={stat.label} className="flex flex-col-reverse justify-end gap-0.5 bg-surface/80 px-3 py-3 backdrop-blur sm:gap-1 sm:px-4 sm:py-4">
                  <dt className="text-[11px] leading-snug text-muted sm:text-xs">{stat.label}</dt>
                  <dd className="font-display text-xl font-bold tracking-tight text-fg sm:text-2xl">{stat.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {app && dict ? (
            <HeroApp
              content={app}
              labels={dict.app}
              className={cn(stats.length > 0 ? "mt-4" : "mt-8 sm:mt-10", "motion-safe:animate-rise motion-safe:[animation-delay:450ms]")}
            />
          ) : null}
        </div>

        <div className="relative isolate mx-auto w-full max-w-md motion-safe:animate-rise motion-safe:[animation-delay:300ms] lg:max-w-none">
          <ZodiacWheel
            className={cn(
              "mx-auto w-full",
              card &&
                "absolute left-1/2 top-1/2 -z-10 w-[150%] max-w-[44rem] -translate-x-1/2 -translate-y-1/2 opacity-80 lg:left-[54%] lg:w-[128%] lg:opacity-100",
            )}
          />
          {card && dict ? (
            <div className="relative mx-auto max-w-md">
              {card.badges.length > 0 ? (
                <ul className="mb-3 flex flex-wrap justify-center gap-2 sm:hidden">
                  {card.badges.map((badge, index) => (
                    <li
                      key={badge}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-medium text-fg shadow-sm backdrop-blur"
                    >
                      <span className={cn("size-2 rounded-full", index === 0 ? "bg-graha-budh" : "bg-graha-surya")} />
                      {badge}
                    </li>
                  ))}
                </ul>
              ) : null}
              {card.badges.map((badge, index) => (
                <p
                  key={badge}
                  className={cn(
                    "absolute z-10 hidden items-center gap-2 whitespace-nowrap rounded-full border border-border/80 bg-surface/90 px-3.5 py-2 text-xs font-medium text-fg shadow-[0_12px_30px_-18px_rgb(var(--c-primary)/0.6)] backdrop-blur motion-safe:animate-float sm:flex",
                    index === 0 ? "-left-4 -top-4 xl:-left-10" : "-bottom-4 -right-3 motion-safe:[animation-delay:-3s] xl:-right-8",
                  )}
                >
                  <span className={cn("size-2 rounded-full", index === 0 ? "bg-graha-budh" : "bg-graha-surya")} />
                  {badge}
                </p>
              ))}
              <QuickKundliCardLazy content={card} labels={dict.tools.form} savedLabels={dict.tools.saved} locale={locale} />
            </div>
          ) : null}
        </div>
      </Container>

      {/* Wrapper centres the cue; the icon's own transform is left free for the animation. */}
      <span aria-hidden className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 md:block">
        <ChevronDown className="size-6 text-accent-ink motion-safe:animate-scroll-cue" />
      </span>
    </section>
  );
}
