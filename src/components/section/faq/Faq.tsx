import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { JsonLd } from "@/components/common/JsonLd";
import { Reveal } from "@/components/common/motion/Reveal";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import { SectionHeading } from "@/components/common/SectionHeading";
import { faqJsonLd } from "@/lib/seo/json-ld";
import type { FaqContent, SectionProps } from "@/types";

/**
 * Questions and answers as native `<details>` (works without JavaScript and is
 * fully readable by search engines), plus matching FAQPage structured data.
 */
export function Faq({ id, content, locale }: SectionProps<FaqContent>) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-20 md:py-24">
      <JsonLd data={faqJsonLd(content.items)} />
      <Container className="grid grid-cols-1 gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHeading
            id={`${id}-title`}
            eyebrow={content.eyebrow}
            title={content.title}
            subtitle={content.subtitle}
            align="left"
            className="lg:sticky lg:top-28"
          />
          {content.cta ? (
            <Reveal className="mt-8">
              <ButtonLink href={content.cta.href} locale={locale} variant="secondary">
                {content.cta.label}
              </ButtonLink>
            </Reveal>
          ) : null}
        </div>

        <StaggerGroup className="space-y-3" stagger={0.05}>
          {content.items.map((item) => (
            <StaggerItem key={item.question}>
              <details className="group rounded-2xl border border-border bg-surface transition-colors open:border-accent-ink/40">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-subtle text-accent-ink transition-transform duration-300 group-open:rotate-45">
                    <Plus className="size-4" aria-hidden />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-pretty leading-relaxed text-muted motion-safe:group-open:animate-rise">
                  {item.answer}
                </p>
              </details>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </Container>
    </section>
  );
}
