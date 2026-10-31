import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import type { JourneyContent, SectionProps } from "@/types";
import { JourneySteps } from "./JourneySteps";

/** "How a consultation works": the steps as simple cards in a row, joined by arrows. */
export function Journey({ id, content }: SectionProps<JourneyContent>) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="relative isolate scroll-mt-24 overflow-hidden py-20 md:py-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_60%_at_50%_50%,rgb(var(--c-accent)/0.08),transparent_70%)]"
      />
      <Container>
        <SectionHeading
          id={`${id}-title`}
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
        />
        <JourneySteps steps={content.steps} />
      </Container>
    </section>
  );
}
