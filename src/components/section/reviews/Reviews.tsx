import { CalendarCheck, PenLine, Quote, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/motion/Reveal";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import { SectionHeading } from "@/components/common/SectionHeading";
import { i18nConfig } from "@/config/i18n.config";
import { getReviews, getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import { profileUrl, SOCIAL_NAMES } from "@/lib/reviews/social";
import { cn } from "@/lib/utils/cn";
import type { Review, ReviewsContent, SectionProps, UiDictionary } from "@/types";

/** Reviews shown by the `showcase` variant (home, About); the rest are on `/reviews/`. */
const SHOWCASE_LIMIT = 6;

/**
 * Reviews longer than this (characters, roughly four lines on a card) start
 * clamped to four lines with "Read more", so every card in a row ends level.
 * Shorter ones are never clamped, so no text is ever hidden without a way to read it.
 */
const LONG_REVIEW = 140;

/** The review text with its `highlight` phrase (copied exactly from the text) under a soft gold highlighter. */
function ReviewText({ review }: { review: Review }) {
  const at = review.highlight ? review.text.indexOf(review.highlight) : -1;
  if (!review.highlight || at < 0) return <>{review.text}</>;
  return (
    <>
      {review.text.slice(0, at)}
      <mark className="rounded-sm bg-transparent bg-[linear-gradient(transparent_60%,rgb(var(--c-accent)/0.35)_60%)] text-fg">
        {review.highlight}
      </mark>
      {review.text.slice(at + review.highlight.length)}
    </>
  );
}

type ReviewCardProps = {
  review: Review;
  serviceName?: string;
  labels: UiDictionary["reviews"];
};

/** One review in the client's own words: quote, then who wrote it, for which consultation, in which language. */
function ReviewCard({ review, serviceName, labels }: ReviewCardProps) {
  const details = [serviceName, review.place].filter(Boolean).join(" · ");
  const long = review.text.length > LONG_REVIEW;
  const toggleId = `review-more-${review.id}`;
  const toggleLabel = "cursor-pointer text-sm font-medium text-accent-ink hover:underline peer-focus-visible:rounded peer-focus-visible:ring-2 peer-focus-visible:ring-accent";
  return (
    <figure className="relative flex h-full flex-col rounded-3xl border border-border bg-surface p-6 shadow-[0_20px_50px_-40px_rgb(var(--c-primary)/0.5)] transition duration-300 hover:-translate-y-1 hover:border-accent-ink/30 md:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-accent/15 text-accent-ink">
          <Quote className="size-4 fill-current" aria-hidden />
        </span>
        {review.sample ? (
          <span className="rounded-full border border-dashed border-accent-ink/60 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-accent-ink">
            {labels.sample}
          </span>
        ) : review.booked ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">
            <CalendarCheck className="size-3.5 text-accent-ink" aria-hidden />
            {labels.booked}
          </span>
        ) : null}
      </div>
      <blockquote lang={review.lang} className="mt-5 flex-1">
        {/* "Read more" without JavaScript: a hidden checkbox unclamps the text and swaps the two labels. */}
        {long ? <input id={toggleId} type="checkbox" aria-label={labels.readMore} className="peer sr-only" /> : null}
        <p className={cn("text-pretty leading-relaxed text-fg", long && "line-clamp-4 peer-checked:line-clamp-none")}>
          <ReviewText review={review} />
        </p>
        {long ? (
          <>
            <label htmlFor={toggleId} aria-hidden className={cn(toggleLabel, "mt-2 inline-block peer-checked:hidden")}>
              {labels.readMore}
            </label>
            <label htmlFor={toggleId} aria-hidden className={cn(toggleLabel, "mt-2 hidden peer-checked:inline-block")}>
              {labels.showLess}
            </label>
          </>
        ) : null}
      </blockquote>
      <figcaption className="mt-6 flex items-center gap-3 border-t border-border/70 pt-5">
        {/* The client's initial (no photos: clients stay private). */}
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full bg-primary font-display text-base font-bold text-on-primary"
        >
          {review.name.charAt(0)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">{review.name}</span>
          {details ? <span className="block text-sm leading-snug text-muted">{details}</span> : null}
          {/* Their social account, only when they agreed to show it with their review. */}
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
        <span className="shrink-0 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">
          {i18nConfig.settings[review.lang].label}
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * Client stories, kept calm so they read as trustworthy: a plain grid of
 * cards (a swipeable row on phones), nothing that moves on its own, and one
 * invitation to share an experience (the review page). Only approved
 * reviews - never invented ones, ratings or counts.
 */
export async function Reviews({ id, content, variant, locale }: SectionProps<ReviewsContent>) {
  const dict = await getDictionary(locale);
  const all = getReviews();
  const reviews = variant === "showcase" ? all.slice(0, SHOWCASE_LIMIT) : all;
  const serviceNames = new Map(getServices(locale).map((service) => [service.slug, service.name]));
  // The "real clients" promise would be untrue while placeholders are on show (preview builds only).
  const promise = all.some((review) => review.sample) ? undefined : content.promise;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-20 md:py-24">
      <Container>
        <SectionHeading id={`${id}-title`} eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />

        {/* Phones: a row to swipe, the next card peeking in. Wider screens: a grid whose rows end level. Focusable so keyboards can scroll it. */}
        <div
          role="region"
          aria-label={content.title}
          tabIndex={0}
          className="-mx-4 mt-12 overflow-x-auto px-4 pb-2 [scrollbar-width:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent md:mx-0 md:overflow-visible md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          <StaggerGroup className="flex snap-x snap-mandatory gap-4 md:grid md:grid-cols-2 md:gap-5 lg:grid-cols-3">
            {reviews.map((review) => (
              <StaggerItem key={review.id} className="w-[85%] shrink-0 snap-center md:w-auto">
                <ReviewCard
                  review={review}
                  serviceName={review.service ? serviceNames.get(review.service) : undefined}
                  labels={dict.reviews}
                />
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>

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
