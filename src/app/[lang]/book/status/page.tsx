import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingStatusPage } from "@/components/section/booking/BookingStatusPage";
import { bookingSchema } from "@/components/section/booking/booking.schema";
import { isLocale } from "@/config/i18n.config";
import { getServices } from "@/lib/catalog/get-catalog";
import { getPageContent } from "@/lib/content/get-page-content";
import { buildPageMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ params }: PageProps<"/[lang]/book/status">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const content = bookingSchema.parse((await getPageContent("book", lang)).sections.booking);
  const metadata = buildPageMetadata(lang, "/book/status/", content.statusMeta);
  return { ...metadata, robots: { index: false, follow: false } };
}

/**
 * A booking's status (`?id=` from the confirmation, emails and the account
 * page). Private, never indexed. Built with WhatsApp booking too: the team's
 * bookings made in the dashboard email clients this page.
 */
export default async function BookingStatusRoute({ params }: PageProps<"/[lang]/book/status">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const page = await getPageContent("book", lang);
  const content = bookingSchema.parse(page.sections.booking);
  const serviceNames = Object.fromEntries(getServices(lang).map((service) => [service.slug, service.name]));

  return <BookingStatusPage content={content} serviceNames={serviceNames} locale={lang} />;
}
