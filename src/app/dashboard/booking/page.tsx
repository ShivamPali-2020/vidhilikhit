import type { Metadata } from "next";
import { BookingDetail } from "@/components/dashboard/BookingDetail";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().bookings.title };

const serviceNames = Object.fromEntries(getServices("en").map((service) => [service.slug, service.name]));

/** One booking (`?id=` from the owner's emails and the lists; read in the browser, as the site is static). */
export default function DashboardBookingPage() {
  return <BookingDetail serviceNames={serviceNames} />;
}
