import { Sparkle } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Logo } from "@/components/common/logo/Logo";
import { StarField } from "@/components/common/StarField";
import type { HeroContent, SectionProps } from "@/types";

/**
 * Opening section: headline, calls to action and trust facts over a slowly
 * turning mandala and a star field.
 *
 * Phase 0 version — Phase 1 replaces it with the full "Cosmic Lotus" hero
 * (orbiting grahas, parallax, Quick Kundli card; docs/PLAN.md §6).
 * Entrance animation is CSS (`animate-rise`) so the hero shows before JavaScript loads.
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
      {/* The logo mandala, very large and faint, turning slowly. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 w-[min(130vw,58rem)] -translate-x-1/2 -translate-y-1/2 opacity-[0.18] dark:opacity-[0.12]"
      >
        <Logo
          variant="mark"
          markClassName="text-brand-gold"
          className="w-full motion-safe:animate-orbit-slower"
        />
      </div>

      <Container className="flex flex-col items-center text-center">
        {eyebrow ? (
          <p className="rounded-full border border-border bg-surface/60 px-4 py-1.5 text-sm font-medium text-muted backdrop-blur motion-safe:animate-rise">
            {eyebrow}
          </p>
        ) : null}

        <h1 className="mt-6 max-w-4xl text-balance font-display text-5xl font-semibold leading-[1.08] tracking-tight text-fg motion-safe:animate-rise motion-safe:[animation-delay:90ms] sm:text-6xl md:text-7xl">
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
    </section>
  );
}
