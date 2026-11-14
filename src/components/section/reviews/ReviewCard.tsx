import { CalendarCheck, Quote } from "lucide-react";
import { i18nConfig } from "@/config/i18n.config";
import { profileUrl, SOCIAL_NAMES } from "@/lib/reviews/social";
import { cn } from "@/lib/utils/cn";
import type { Review, UiDictionary } from "@/types";
import { RichReview } from "@/components/common/reviews/RichReview";

export type ReviewLabels = UiDictionary["reviews"];

/** The client's initial in a gold ring (no photos: clients stay private). */
export function ReviewAvatar({ name, className }: { name: string; className?: string }) {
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
export function ReviewByline({ review, serviceName, lang }: { review: Review; serviceName?: string; lang: Review["lang"] }) {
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
export function ReviewTrustChip({ review, labels }: { review: Review; labels: ReviewLabels }) {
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

/** One review in the client's own words, for the wall / swipe lane. */
export function ReviewCard({ review, serviceName, labels }: { review: Review; serviceName?: string; labels: ReviewLabels }) {
  return (
    <figure className="flex flex-col rounded-3xl border border-border bg-surface p-6 shadow-[0_20px_50px_-40px_rgb(var(--c-primary)/0.5)] transition duration-300 hover:-translate-y-1 hover:border-accent-ink/30 md:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent-ink">
          <Quote className="size-4 fill-current" aria-hidden />
        </span>
        <ReviewTrustChip review={review} labels={labels} />
      </div>
      <blockquote lang={review.lang} className="mt-5">
        <RichReview text={review.text} highlights={review.highlights} className="text-fg" />
      </blockquote>
      <figcaption className="mt-6 flex items-center gap-3 border-t border-border/70 pt-5">
        <ReviewAvatar name={review.name} className="size-11 text-base" />
        <ReviewByline review={review} serviceName={serviceName} lang={review.lang} />
      </figcaption>
    </figure>
  );
}

