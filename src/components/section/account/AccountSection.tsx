import { Container } from "@/components/common/Container";
import { i18nConfig } from "@/config/i18n.config";
import { getServices } from "@/lib/catalog/get-catalog";
import type { PlanBookableService } from "@/types";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import { getPageContent } from "@/lib/content/get-page-content";
import { bookingSchema } from "@/components/section/booking/booking.schema";
import type { AccountContent, SectionProps } from "@/types";
import { AccountViewLazy } from "./AccountView.lazy";

/**
 * The account page's one section. Hands the interactive view everything it
 * needs from the build: labels, consultation names (bookings store the slug),
 * the language list for the profile form and the rashi names.
 */
export async function AccountSection({ id, content, locale }: SectionProps<AccountContent>) {
  const [dict, names, page] = await Promise.all([getDictionary(locale), getAstroNames(locale), getPageContent("book", locale)]);
  const booking = bookingSchema.parse(page.sections.booking);
  const services = getServices(locale);
  const serviceNames = Object.fromEntries(services.map((service) => [service.slug, service.name]));
  const bookableServices: PlanBookableService[] = services.map((service) => ({
    slug: service.slug,
    name: service.name,
    durationMinutes: service.durationMinutes,
    asks: service.combo ? null : service.asks,
    form: service.combo ? service.combo.form : (service.questions ?? []),
    consultations: service.combo ? service.combo.consultations : null,
  }));
  const languages = i18nConfig.locales.map((code) => ({ value: code, label: i18nConfig.settings[code].label }));

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="relative isolate min-h-[70vh] scroll-mt-24 pb-24 pt-24 md:pb-24 md:pt-36"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[32rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--c-accent)/0.14),transparent_70%)]"
      />
      <Container>
        <AccountViewLazy
          titleId={`${id}-title`}
          content={content}
          formLabels={dict.tools.form}
          phoneLabels={dict.phone}
          locale={locale}
          serviceNames={serviceNames}
          bookableServices={bookableServices}
          bookingLabels={{ time: booking.time, details: booking.details }}
          languages={languages}
          rashiNames={names.rashis.map((rashi) => rashi.name)}
          appLabels={dict.app}
        />
      </Container>
    </section>
  );
}
