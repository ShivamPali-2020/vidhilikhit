import { Languages, Quote } from "lucide-react";
import Image from "next/image";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Logo } from "@/components/common/logo/Logo";
import { Reveal } from "@/components/common/motion/Reveal";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import type { MeetSiddheshContent, SectionProps } from "@/types";

/**
 * Siddhesh's introduction: circular portrait ringed by the slowly turning gold
 * mandala with a floating "10+ years" badge, his lineage as a timeline, and
 * specialities. The `story` variant adds his longer story and a quote.
 */
export function MeetSiddhesh({ id, content, variant, locale }: SectionProps<MeetSiddheshContent>) {
  const showStory = variant === "story";

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="relative scroll-mt-24 overflow-hidden bg-subtle py-20 md:py-24">
      <Container className="grid grid-cols-1 items-start gap-14 md:grid-cols-[0.9fr_1.1fr] md:gap-16">
        <Reveal className="md:sticky md:top-28">
          <div className="relative mx-auto aspect-square w-full max-w-[22rem]">
            {/* Mandala halo, larger than the photo, turning slowly. */}
            <div aria-hidden className="absolute -inset-[14%] opacity-40 dark:opacity-30">
              <Logo variant="mark" markClassName="text-brand-gold" className="w-full motion-safe:animate-orbit-slow" />
            </div>
            <Image
              src={content.image.src}
              alt={content.image.alt}
              width={720}
              height={720}
              sizes="(min-width: 768px) 22rem, 80vw"
              className="relative size-full rounded-full object-cover shadow-2xl shadow-black/20 ring-4 ring-bg"
            />
            <div className="absolute -bottom-2 right-0 rounded-2xl border border-border bg-surface px-4 py-3 shadow-xl shadow-black/10 motion-safe:animate-float sm:-right-4">
              <p className="font-display text-4xl font-semibold leading-none text-accent-ink">{content.badge.value}</p>
              <p className="mt-1 text-xs font-medium text-muted">{content.badge.label}</p>
            </div>
          </div>
        </Reveal>

        <div>
          <Reveal>
            {content.eyebrow ? <Eyebrow>{content.eyebrow}</Eyebrow> : null}
            <h2 id={`${id}-title`} className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight text-fg md:text-[2.625rem]">
              {content.title}
            </h2>
            <p className="mt-5 text-pretty text-lg leading-relaxed text-muted">{content.intro}</p>
            {showStory
              ? content.story.map((paragraph) => (
                  <p key={paragraph} className="mt-4 text-pretty leading-relaxed text-muted">
                    {paragraph}
                  </p>
                ))
              : null}
          </Reveal>

          {content.quote ? (
            <Reveal>
              <blockquote className="relative mt-8 rounded-3xl border border-border bg-surface p-6 pl-14">
                <Quote className="absolute left-5 top-6 size-6 text-accent-ink" aria-hidden />
                <p className="font-display text-lg font-medium leading-relaxed text-fg">{content.quote}</p>
              </blockquote>
            </Reveal>
          ) : null}

          {/* Lineage timeline: a gold line with a dot per step. */}
          <StaggerGroup className="relative mt-10 space-y-7 border-l border-accent-ink/30 pl-7">
            {content.timeline.map((step) => (
              <StaggerItem key={step.title} className="relative">
                <span
                  aria-hidden
                  className="absolute -left-[2.15rem] top-1.5 size-3 rounded-full bg-accent ring-4 ring-subtle"
                />
                <h3 className="font-display text-xl font-semibold text-fg">{step.title}</h3>
                <p className="mt-1 leading-relaxed text-muted">{step.text}</p>
              </StaggerItem>
            ))}
          </StaggerGroup>

          {content.specialities.length > 0 ? (
            <Reveal className="mt-10">
              <h3 className="text-sm font-semibold text-fg">{content.specialitiesLabel}</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {content.specialities.map((item) => (
                  <li key={item} className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-fg">
                    {item}
                  </li>
                ))}
              </ul>
            </Reveal>
          ) : null}

          {content.languages || content.cta ? (
            <Reveal className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              {content.cta ? (
                <ButtonLink href={content.cta.href} locale={locale} size="lg">
                  {content.cta.label}
                </ButtonLink>
              ) : null}
              {content.languages ? (
                <p className="inline-flex items-center gap-2 text-sm text-muted">
                  <Languages className="size-4 text-accent-ink" aria-hidden />
                  {content.languages}
                </p>
              ) : null}
            </Reveal>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
