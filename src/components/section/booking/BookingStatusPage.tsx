import { Container } from "@/components/common/Container";
import type { Locale } from "@/types";
import type { BookingContent } from "./booking.schema";
import { BookingStatusView } from "./BookingStatusView";

type BookingStatusPageProps = {
  content: BookingContent;
  /** Consultation names in this language, by slug (bookings store the slug). */
  serviceNames: Record<string, string>;
  locale: Locale;
};

/** The status page (`/book/status/?id=…`): the booking's state, read in the browser. */
export function BookingStatusPage({ content, serviceNames, locale }: BookingStatusPageProps) {
  return (
    <section className="relative isolate min-h-[70vh] pb-20 pt-28 md:pb-28 md:pt-36">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--c-accent)/0.14),transparent_70%)]"
      />
      <Container className="max-w-3xl">
        <BookingStatusView content={content} serviceNames={serviceNames} locale={locale} />
      </Container>
    </section>
  );
}
