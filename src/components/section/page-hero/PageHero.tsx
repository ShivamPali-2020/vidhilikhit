import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Logo } from "@/components/common/logo/Logo";
import { StarField } from "@/components/common/StarField";
import { cn } from "@/lib/utils/cn";
import type { PageHeroContent, SectionProps } from "@/types";

/**
 * Opening section of inner pages: breadcrumbs, eyebrow, `<h1>`, subtitle and an
 * optional button. CSS entrance so it shows before JavaScript loads.
 */
export function PageHero({ id, content, variant, locale }: SectionProps<PageHeroContent>) {
  const { eyebrow, title, subtitle, cta, breadcrumbs } = content;
  const decorated = variant === "mandala";

  return (
    <section
      id={id}
      className={cn(
        "relative isolate overflow-hidden border-b border-border/60 pt-28 md:pt-36",
        decorated ? "pb-16 md:pb-24" : "pb-10 md:pb-14",
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_85%_0%,rgb(var(--c-accent)/0.16),transparent_70%)]"
      />
      {decorated ? (
        <>
          <StarField className="-z-10 opacity-70" />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-32 top-1/2 -z-10 w-[28rem] -translate-y-1/2 opacity-[0.16] md:-right-16 md:w-[34rem] dark:opacity-[0.12]"
          >
            <Logo variant="mark" markClassName="text-brand-gold" className="w-full motion-safe:animate-orbit-slower" />
          </div>
        </>
      ) : null}

      <Container>
        {breadcrumbs ? (
          <Breadcrumbs {...breadcrumbs} locale={locale} className="motion-safe:animate-rise" />
        ) : null}
        <div className="mt-6 max-w-3xl">
          {eyebrow ? (
            <Eyebrow className="motion-safe:animate-rise motion-safe:[animation-delay:60ms]">{eyebrow}</Eyebrow>
          ) : null}
          <h1 className="mt-3 text-balance font-display text-[2.125rem] font-semibold leading-[1.12] tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:120ms] sm:text-5xl md:text-[3.25rem]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted motion-safe:animate-rise motion-safe:[animation-delay:180ms]">
              {subtitle}
            </p>
          ) : null}
          {cta ? (
            <ButtonLink
              href={cta.href}
              locale={locale}
              size="lg"
              className="mt-8 motion-safe:animate-rise motion-safe:[animation-delay:240ms]"
            >
              {cta.label}
            </ButtonLink>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
