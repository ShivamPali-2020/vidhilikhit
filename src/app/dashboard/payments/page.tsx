import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { PaymentsPage } from "@/components/dashboard/payments/PaymentsPage";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().payments.title };

/** Consultation names by slug, hidden ones included (old payments may be for them). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));

/** Every Razorpay payment, with totals and a CSV download. */
export default function DashboardPaymentsPage() {
  return <PaymentsPage serviceNames={serviceNames} />;
}
