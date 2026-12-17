import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { InsightsPage } from "@/components/dashboard/insights/InsightsPage";
import { INSIGHTS_ON } from "@/config/features.config";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().insights.title };

/** Consultation names by slug, hidden ones and combos too (old bookings may hold one). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));
/** The same names in Hindi and Marathi (where they have them), for the WhatsApp message in a client's language. */
const namesIn = (locale: "hi" | "mr") =>
  Object.fromEntries(Object.entries(getServicesCatalog(locale).items).map(([slug, item]) => [slug, item.name]));
const localNames = { hi: namesIn("hi"), mr: namesIn("mr") };

/** How the practice is doing: bookings, money (owners), clients, the website, plans and payment problems. Not found while switched off (`INSIGHTS_ON`). */
export default function DashboardInsightsPage() {
  if (!INSIGHTS_ON) notFound();
  return <InsightsPage serviceNames={serviceNames} localNames={localNames} />;
}
