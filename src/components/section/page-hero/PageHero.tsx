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
 *
 * On phones it stays short, so what the page is for (a tool's form, the
 * reviews, the ways to get in touch) starts on the first screen: no
 * breadcrumbs (the tab bar shows where you are; search engines still get
 * them as structured data), a smaller title and subtitle, less space below,
 * and the next section starts closer too.
 */
export function PageHero({ id, content, variant, locale }: SectionProps<PageHeroContent>) {
  const { eyebrow, title, subtitle, cta, breadcrumbs } = content;
  const decorated = variant === "mandala";

  return (
    <section
      id={id}
      className={cn(
        "relative isolate overflow-hidden border-b border-border/60 pt-24 sm:pt-28 md:pt-36",
        decorated ? "pb-8 sm:pb-16 md:pb-24" : "pb-8 sm:pb-10 md:pb-14",
        // The section after this one starts closer on phones (beating its own top padding).
        "max-sm:[&+section]:pt-8",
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
          <Breadcrumbs {...breadcrumbs} locale={locale} className="motion-safe:animate-rise max-sm:hidden" />
        ) : null}
        <div className="max-w-3xl sm:mt-6">
          {eyebrow ? (
            <Eyebrow className="motion-safe:animate-rise motion-safe:[animation-delay:60ms]">{eyebrow}</Eyebrow>
          ) : null}
          <h1 className="mt-3 text-balance font-display text-[1.875rem] font-semibold leading-[1.12] tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:120ms] sm:text-5xl md:text-[3.25rem]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-3 max-w-2xl text-pretty text-base leading-relaxed text-muted sm:mt-5 sm:text-lg motion-safe:animate-rise motion-safe:[animation-delay:180ms]">
              {subtitle}
            </p>
          ) : null}
          {cta ? (
            <ButtonLink
              href={cta.href}
              locale={locale}
              size="lg"
              className="mt-6 motion-safe:animate-rise sm:mt-8 motion-safe:[animation-delay:240ms]"
            >
              {cta.label}
            </ButtonLink>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
