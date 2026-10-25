import { MessageCircle, Quote } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Logo } from "@/components/common/logo/Logo";
import { Reveal } from "@/components/common/motion/Reveal";
import { SectionHeading } from "@/components/common/SectionHeading";
import { whatsappHref } from "@/lib/booking";
import { getReviews, getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils/cn";
import type { Review, ReviewsContent, SectionProps } from "@/types";

/** Below this many reviews the moving rows would repeat too visibly; show a featured quote instead. */
const MIN_FOR_MARQUEE = 6;

type ReviewCardProps = { review: Review; serviceName?: string; size?: "md" | "lg"; className?: string };

/** One review in the client's own words (and language). */
function ReviewCard({ review, serviceName, size = "md", className }: ReviewCardProps) {
  return (
    <figure className={cn("relative rounded-3xl border border-border bg-surface p-6", className)}>
      <Quote className="size-6 text-accent-ink" aria-hidden />
      <blockquote lang={review.lang} className="mt-4">
        <p className={cn("text-pretty leading-relaxed text-fg", size === "lg" ? "font-display text-2xl italic md:text-3xl" : "")}>
          {review.text}
        </p>
      </blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <span
          aria-hidden
          className="inline-flex size-10 items-center justify-center rounded-full bg-subtle font-display text-lg font-semibold text-accent-ink"
        >
          {review.name.charAt(0)}
        </span>
        <span>
          <span className="block font-semibold text-fg">{review.name}</span>
          {serviceName || review.place ? (
            <span className="block text-sm text-muted">{[serviceName, review.place].filter(Boolean).join(" · ")}</span>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * Client reviews. Honest by design: shows only approved reviews, never
 * invented ratings, and invites past clients to add theirs on WhatsApp.
 */
export async function Reviews({ id, content, variant, locale }: SectionProps<ReviewsContent>) {
  const dict = await getDictionary(locale);
  const reviews = getReviews();
  const serviceNames = new Map(getServices(locale).map((service) => [service.slug, service.name]));
  const nameFor = (review: Review) => (review.service ? serviceNames.get(review.service) : undefined);

  const shareCard = (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-3xl bg-primary p-6 text-on-primary md:p-8">
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-16 w-56 opacity-20">
        <Logo variant="mark" markClassName="text-on-primary" className="w-full motion-safe:animate-orbit-slow" />
      </div>
      <div className="relative">
        <h3 className="font-display text-2xl font-semibold">{content.share.title}</h3>
        <p className="mt-2 leading-relaxed opacity-85">{content.share.text}</p>
      </div>
      <a
        href={whatsappHref(dict.booking.review)}
        target="_blank"
        rel="noopener noreferrer"
        className="relative mt-6 inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-on-primary px-5 text-sm font-medium text-primary transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
      >
        <MessageCircle className="size-4" aria-hidden />
        {content.share.label}
      </a>
    </div>
  );

  const showMarquee = variant === "showcase" && reviews.length >= MIN_FOR_MARQUEE;
  const half = Math.ceil(reviews.length / 2);
  const rows = [reviews.slice(0, half), reviews.slice(half)];

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 overflow-hidden py-20 md:py-24">
      <Container>
        <SectionHeading id={`${id}-title`} eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />
      </Container>

      {showMarquee ? (
        // Two rows drifting in opposite directions; each row is doubled so the loop is seamless.
        <div className="group mt-12 space-y-5 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
          {rows.map((row, rowIndex) => (
            <div key={rowIndex} className="flex w-max gap-5 motion-safe:animate-marquee group-hover:[animation-play-state:paused] [&:nth-child(2)]:[animation-direction:reverse]">
              {[...row, ...row].map((review, index) => (
                <ReviewCard
                  key={`${review.id}-${index}`}
                  review={review}
                  serviceName={nameFor(review)}
                  className="w-80 shrink-0"
                />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <Container>
          {variant === "wall" ? (
            <div className="mt-12 gap-5 sm:columns-2 lg:columns-3 [&>*]:mb-5 [&>*]:break-inside-avoid">
              {reviews.map((review) => (
                <Reveal key={review.id}>
                  <ReviewCard review={review} serviceName={nameFor(review)} />
                </Reveal>
              ))}
              <Reveal>{shareCard}</Reveal>
            </div>
          ) : (
            <div className="mt-12 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
              {reviews[0] ? (
                <Reveal className="h-full">
                  <ReviewCard review={reviews[0]} serviceName={nameFor(reviews[0])} size="lg" className="h-full p-8 md:p-10" />
                </Reveal>
              ) : null}
              <Reveal delay={0.1} className="h-full">
                {shareCard}
              </Reveal>
            </div>
          )}
        </Container>
      )}

      {content.cta ? (
        <Container>
          <Reveal className="mt-10 text-center">
            <ButtonLink href={content.cta.href} locale={locale} variant="secondary" size="lg">
              {content.cta.label}
            </ButtonLink>
          </Reveal>
        </Container>
      ) : null}
    </section>
  );
}
