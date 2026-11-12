import { PenLine, Quote, ShieldCheck, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/motion/Reveal";
import { RichReview } from "@/components/common/reviews/RichReview";
import { SectionHeading } from "@/components/common/SectionHeading";
import { getReviews, getServices } from "@/lib/catalog/get-catalog";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { Review, ReviewsContent, SectionProps } from "@/types";
import { ReviewAvatar, ReviewByline, ReviewCard, ReviewTrustChip, type ReviewLabels } from "./ReviewCard";
import { ReviewsWall } from "./ReviewsWall";

/** Reviews shown by the `showcase` variant (home, About); the rest are on `/reviews/`. */
const SHOWCASE_LIMIT = 7;

type Labels = ReviewLabels;

/** The strongest story, told big: an editorial pull-quote on a soft gold wash. */
function FeaturedReview({ review, serviceName, labels }: { review: Review; serviceName?: string; labels: Labels }) {
  return (
    <Reveal>
      <figure className="relative overflow-hidden rounded-[2rem] border border-accent-ink/20 bg-gradient-to-br from-accent/[0.12] via-surface to-surface p-7 shadow-[0_30px_70px_-50px_rgb(var(--c-primary)/0.6)] md:p-10">
        <Quote aria-hidden className="pointer-events-none absolute -right-3 -top-4 size-28 fill-accent/10 text-accent/10 md:size-40" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-accent-ink">
            <Sparkles className="size-3.5" aria-hidden />
            {labels.featured}
          </span>
          <ReviewTrustChip review={review} labels={labels} />
        </div>
        <blockquote lang={review.lang} className="relative mt-6 max-w-3xl">
          <RichReview text={review.text} highlights={review.highlights} className="text-lg text-fg md:text-xl" />
        </blockquote>
        <figcaption className="relative mt-7 flex items-center gap-3 border-t border-border/60 pt-6">
          <ReviewAvatar name={review.name} className="size-12 text-lg" />
          <ReviewByline review={review} serviceName={serviceName} lang={review.lang} />
        </figcaption>
      </figure>
    </Reveal>
  );
}

/**
 * Client stories, told to feel premium yet trustworthy: a featured pull-quote,
 * then an editorial wall that lets long stories breathe (a swipeable lane on
 * phones, a masonry of columns on wider screens). Nothing moves on its own.
 * Only approved reviews - never invented ones, ratings or counts.
 */
export async function Reviews({ id, content, variant, locale }: SectionProps<ReviewsContent>) {
  const dict = await getDictionary(locale);
  const labels = dict.reviews;
  const all = getReviews();
  const list = variant === "showcase" ? all.slice(0, SHOWCASE_LIMIT) : all;
  const serviceNames = new Map(getServices(locale).map((service) => [service.slug, service.name]));
  const nameOf = (review: Review) => (review.service ? serviceNames.get(review.service) : undefined);
  const [featured, ...rest] = list;
  // The "real clients" promise and count would be untrue while placeholders are on show (preview builds only).
  const real = !all.some((review) => review.sample);
  const promise = real ? content.promise : undefined;

  if (!featured) return null;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-20 md:py-24">
      <Container>
        <SectionHeading id={`${id}-title`} eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />
        {real && all.length > 1 ? (
          <p className="mt-3 flex items-center justify-center gap-2 text-center text-sm font-medium text-muted">
            <ShieldCheck className="size-4 shrink-0 text-accent-ink" aria-hidden />
            {fillTemplate(labels.count, { count: all.length })}
          </p>
        ) : null}

        <div className="mt-12">
          <FeaturedReview review={featured} serviceName={nameOf(featured)} labels={labels} />
        </div>

        {rest.length > 0 ? (
          variant === "wall" ? (
            <ReviewsWall
              items={rest.map((review) => ({ review, serviceName: nameOf(review) }))}
              labels={labels}
              regionLabel={content.title}
              totalStories={all.length}
            />
          ) : (
            <div
              role="region"
              aria-label={content.title}
              tabIndex={0}
              className="-mx-4 mt-6 flex snap-x snap-mandatory items-start gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent md:mx-0 md:mt-8 md:block md:columns-2 md:gap-5 md:overflow-visible md:px-0 md:pb-0 lg:columns-3 [&::-webkit-scrollbar]:hidden"
            >
              {rest.map((review) => (
                <div key={review.id} className="w-[85%] shrink-0 snap-center md:mb-5 md:w-full md:break-inside-avoid">
                  <ReviewCard review={review} serviceName={nameOf(review)} labels={labels} />
                </div>
              ))}
            </div>
          )
        ) : null}

        <Reveal className="mt-10">
          <div className="flex flex-col items-center gap-5 rounded-3xl bg-subtle px-6 py-6 text-center md:flex-row md:justify-between md:px-8 md:text-left">
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-fg">{content.share.title}</p>
              <p className="mt-1 text-sm text-muted">{content.share.text}</p>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-3 sm:flex-row">
              {content.cta ? (
                <ButtonLink href={content.cta.href} locale={locale} variant="secondary">
                  {content.cta.label}
                </ButtonLink>
              ) : null}
              <ButtonLink href="/review/" locale={locale}>
                <PenLine className="size-4" aria-hidden />
                {content.share.label}
              </ButtonLink>
            </div>
          </div>
          {promise ? (
            <p className="mt-5 flex items-center justify-center gap-2 text-center text-sm text-muted">
              <ShieldCheck className="size-4 shrink-0 text-accent-ink" aria-hidden />
              {promise}
            </p>
          ) : null}
        </Reveal>
      </Container>
    </section>
  );
}
