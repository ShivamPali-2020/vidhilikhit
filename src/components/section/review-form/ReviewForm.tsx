import { getSingleServices } from "@/lib/catalog/get-catalog";
import type { ReviewFormContent, SectionProps } from "@/types";
import { Container } from "@/components/common/Container";
import { ReviewFormCard } from "./ReviewFormCard";

/**
 * The review page's form: the client's name, town, consultation, their words,
 * an optional booking reference (shows they booked) and email (private), and
 * their consent. It goes to Supabase (`submit_review()`) and waits there until
 * it's approved in the dashboard.
 */
export function ReviewForm({ id, content, locale }: SectionProps<ReviewFormContent>) {
  const services = getSingleServices(locale).map((service) => ({ slug: service.slug, name: service.name }));
  return (
    <section id={id} aria-label={content.title} className="pb-20 md:pb-24">
      <Container>
        <ReviewFormCard content={content} services={services} locale={locale} />
      </Container>
    </section>
  );
}
