import type { Metadata } from "next";
import { BookingDetail } from "@/components/dashboard/BookingDetail";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getServiceConfigs, getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";

export const metadata: Metadata = { title: getDashboardContent().bookings.title };

const serviceNames = Object.fromEntries(getServices("en").map((service) => [service.slug, service.name]));
/** What each consultation's form asks for (combos keep their own form on the booking). */
const serviceAsks = Object.fromEntries(getServiceConfigs().map((config) => [config.slug, config.asks]));

/** One booking (`?id=` from the owner's emails and the lists; read in the browser, as the site is static). */
export default async function DashboardBookingPage() {
  const { tools, phone } = await getDictionary("en");
  return <BookingDetail serviceNames={serviceNames} serviceAsks={serviceAsks} formLabels={tools.form} phoneLabels={phone} />;
}
