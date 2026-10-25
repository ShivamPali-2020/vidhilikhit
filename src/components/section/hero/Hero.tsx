import { ChevronDown, Sparkle } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { GrahaOrbits } from "@/components/common/art/GrahaOrbits";
import { Container } from "@/components/common/Container";
import { Logo } from "@/components/common/logo/Logo";
import { StarField } from "@/components/common/StarField";
import type { HeroContent, SectionProps } from "@/types";

/**
 * "Cosmic Lotus" opening section: headline, calls to action and trust facts
 * over the logo mandala, the nine grahas on their rings and a star field.
 *
 * Server Component with CSS-only animation (`animate-rise` entrances, orbiting
 * rings), so it shows before JavaScript loads and keeps the page fast.
 * The Quick Kundli card joins it in Phase 2 (docs/PLAN.md §6).
 */
export function Hero({ id, content, locale }: SectionProps<HeroContent>) {
  const { eyebrow, title, subtitle, primaryCta, secondaryCta, highlights } = content;

  return (
    <section
      id={id}
      className="relative isolate flex min-h-[88svh] items-center overflow-hidden pb-20 pt-28 md:pb-28 md:pt-36"
    >
      {/* Soft glow from the top of the sky. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_55%_at_50%_0%,rgb(var(--c-accent)/0.22),transparent_70%)]"
      />
      <StarField className="-z-10" />
      {/* The logo mandala, large and faint, turning slowly inside the grahas' orbits. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 w-[min(165vw,66rem)] -translate-x-1/2 -translate-y-1/2"
      >
        <GrahaOrbits className="w-full opacity-60 md:opacity-90" />
        <div className="absolute inset-[27%] opacity-[0.2] dark:opacity-[0.14]">
          <Logo variant="mark" markClassName="text-brand-gold" className="w-full motion-safe:animate-orbit-slower" />
        </div>
      </div>
      {/* Fade into the page at the bottom so the next section starts cleanly. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-b from-transparent to-bg" />

      <Container className="flex flex-col items-center text-center">
        {eyebrow ? (
          <p className="rounded-full border border-border bg-surface/60 px-4 py-1.5 text-sm font-medium text-muted backdrop-blur motion-safe:animate-rise">
            {eyebrow}
          </p>
        ) : null}

        <h1 className="mt-6 max-w-4xl text-balance font-display text-5xl font-semibold leading-[1.08] tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:90ms] sm:text-6xl md:text-7xl">
          {title}
        </h1>

        <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-muted motion-safe:animate-rise motion-safe:[animation-delay:180ms] md:text-xl">
          {subtitle}
        </p>

        <div className="mt-10 flex w-full flex-col items-stretch gap-3 motion-safe:animate-rise motion-safe:[animation-delay:270ms] sm:w-auto sm:flex-row sm:items-center">
          <ButtonLink href={primaryCta.href} locale={locale} size="lg">
            {primaryCta.label}
          </ButtonLink>
          {secondaryCta ? (
            <ButtonLink href={secondaryCta.href} locale={locale} size="lg" variant="secondary">
              {secondaryCta.label}
            </ButtonLink>
          ) : null}
        </div>

        {highlights.length > 0 ? (
          <ul className="mt-12 flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm text-muted motion-safe:animate-rise motion-safe:[animation-delay:360ms]">
            {highlights.map((highlight) => (
              <li key={highlight} className="flex items-center gap-2">
                <Sparkle className="size-3.5 fill-current text-accent-ink" aria-hidden />
                {highlight}
              </li>
            ))}
          </ul>
        ) : null}
      </Container>

      {/* Wrapper centres the cue; the icon's own transform is left free for the animation. */}
      <span aria-hidden className="absolute bottom-6 left-1/2 -translate-x-1/2">
        <ChevronDown className="size-6 text-accent-ink motion-safe:animate-scroll-cue" />
      </span>
    </section>
  );
}
