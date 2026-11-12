import { CalendarCheck, PenLine, Quote, ShieldCheck, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/motion/Reveal";
import { RichReview } from "@/components/common/reviews/RichReview";
import { SectionHeading } from "@/components/common/SectionHeading";
import { i18nConfig } from "@/config/i18n.config";
import { getReviews, getServices } from "@/lib/catalog/get-catalog";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { profileUrl, SOCIAL_NAMES } from "@/lib/reviews/social";
import { cn } from "@/lib/utils/cn";
import type { Review, ReviewsContent, SectionProps, UiDictionary } from "@/types";

/** Reviews shown by the `showcase` variant (home, About); the rest are on `/reviews/`. */
const SHOWCASE_LIMIT = 7;

type Labels = UiDictionary["reviews"];

/** The client's initial in a gold ring (no photos: clients stay private). */
function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full bg-primary font-display font-bold text-on-primary ring-2 ring-accent/30", className)}
    >
      {name.charAt(0)}
    </span>
  );
}

/** Who wrote it, for which consultation, in which language - with their social account when they agreed to show it. */
function Byline({ review, serviceName, lang }: { review: Review; serviceName?: string; lang: Review["lang"] }) {
  const details = [serviceName, review.place].filter(Boolean).join(" · ");
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-fg">{review.name}</span>
        {details ? <span className="block text-sm leading-snug text-muted">{details}</span> : null}
        {review.social ? (
          <a
            href={profileUrl(review.social.network, review.social.handle)}
            target="_blank"
            rel="nofollow ugc noopener noreferrer"
            className="mt-0.5 block truncate text-xs font-medium text-accent-ink underline-offset-4 hover:underline"
          >
            {SOCIAL_NAMES[review.social.network]} · @{review.social.handle}
          </a>
        ) : null}
      </span>
      <span className="shrink-0 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">{i18nConfig.settings[lang].label}</span>
    </>
  );
}

/** The "Sample" / "Booked a consultation" chip at the top of a card. */
function TrustChip({ review, labels }: { review: Review; labels: Labels }) {
  if (review.sample) {
    return (
      <span className="rounded-full border border-dashed border-accent-ink/60 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-accent-ink">
        {labels.sample}
      </span>
    );
  }
  if (review.booked) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">
        <CalendarCheck className="size-3.5 text-accent-ink" aria-hidden />
        {labels.booked}
      </span>
    );
  }
  return null;
}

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
          <TrustChip review={review} labels={labels} />
        </div>
        <blockquote lang={review.lang} className="relative mt-6 max-w-3xl">
          <RichReview text={review.text} highlights={review.highlights} className="text-lg text-fg md:text-xl" />
        </blockquote>
        <figcaption className="relative mt-7 flex items-center gap-3 border-t border-border/60 pt-6">
          <Avatar name={review.name} className="size-12 text-lg" />
          <Byline review={review} serviceName={serviceName} lang={review.lang} />
        </figcaption>
      </figure>
    </Reveal>
  );
}

/** One review in the client's own words, for the wall / swipe lane. */
function ReviewCard({ review, serviceName, labels }: { review: Review; serviceName?: string; labels: Labels }) {
  return (
    <figure className="flex flex-col rounded-3xl border border-border bg-surface p-6 shadow-[0_20px_50px_-40px_rgb(var(--c-primary)/0.5)] transition duration-300 hover:-translate-y-1 hover:border-accent-ink/30 md:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-ink">
          <Quote className="size-4 fill-current" aria-hidden />
        </span>
        <TrustChip review={review} labels={labels} />
      </div>
      <blockquote lang={review.lang} className="mt-5">
        <RichReview text={review.text} highlights={review.highlights} className="text-fg" />
      </blockquote>
      <figcaption className="mt-6 flex items-center gap-3 border-t border-border/70 pt-5">
        <Avatar name={review.name} className="size-11 text-base" />
        <Byline review={review} serviceName={serviceName} lang={review.lang} />
      </figcaption>
    </figure>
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
