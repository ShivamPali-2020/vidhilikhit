import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { NewBooking } from "@/components/dashboard/new-booking/NewBooking";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { BookableService } from "@/types";

export const metadata: Metadata = { title: getDashboardContent().newBooking.title };

const names = getServicesCatalog("en").items;
/** Every consultation with its published price and length, hidden ones last. */
const services: BookableService[] = getServiceConfigs()
  .map((config) => ({
    slug: config.slug,
    name: names[config.slug]?.name ?? config.slug,
    priceInr: config.priceInr,
    durationMinutes: config.durationMinutes,
    asks: config.asks,
    hidden: config.hidden,
  }))
  .sort((a, b) => Number(a.hidden) - Number(b.hidden));

/** A booking the team makes for a client (`?email=` starts with that client, from their page). */
export default async function DashboardNewBookingPage() {
  const { tools } = await getDictionary("en");
  return <NewBooking services={services} formLabels={tools.form} />;
}
