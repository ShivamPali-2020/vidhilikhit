import { Container } from "@/components/common/Container";
import { formatDate } from "@/lib/format";
import type { LegalContent, SectionProps } from "@/types";

/**
 * A policy document: last-updated date, a contents list (sticky on desktop)
 * and numbered sections with paragraphs and bullet lists.
 */
export function Legal({ id, content, locale }: SectionProps<LegalContent>) {
  const anchor = (index: number) => `${id}-${index + 1}`;

  return (
    <section id={id} className="py-12 md:py-16">
      <Container className="grid gap-10 lg:grid-cols-[16rem_1fr] lg:gap-16">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-sm text-muted">
            {content.updatedLabel}:{" "}
            <time dateTime={content.updated} className="font-medium text-fg">
              {formatDate(content.updated, locale)}
            </time>
          </p>
          <nav aria-label={content.contentsLabel} className="mt-6 hidden lg:block">
            <p className="text-sm font-semibold text-fg">{content.contentsLabel}</p>
            <ol className="mt-3 space-y-2 border-l border-border text-sm">
              {content.sections.map((section, index) => (
                <li key={section.heading}>
                  <a
                    href={`#${anchor(index)}`}
                    className="-ml-px block border-l border-transparent pl-4 text-muted transition-colors hover:border-accent-ink hover:text-fg"
                  >
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="max-w-3xl">
          {content.intro ? <p className="text-lg leading-relaxed text-fg">{content.intro}</p> : null}
          {content.sections.map((section, index) => (
            <div key={section.heading} id={anchor(index)} className="mt-10 scroll-mt-28 first:mt-0">
              <h2 className="font-display text-2xl font-semibold text-fg md:text-3xl">
                <span className="mr-2 text-accent-ink">{index + 1}.</span>
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="mt-4 text-pretty leading-relaxed text-muted">
                  {paragraph}
                </p>
              ))}
              {section.list.length > 0 ? (
                <ul className="mt-4 list-disc space-y-2 pl-5 text-muted marker:text-accent-ink">
                  {section.list.map((item) => (
                    <li key={item} className="pl-1 leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
