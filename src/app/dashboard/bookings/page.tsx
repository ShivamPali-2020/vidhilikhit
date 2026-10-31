import type { Metadata } from "next";
import { BookingsList } from "@/components/dashboard/BookingsList";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().bookings.title };

const serviceNames = Object.fromEntries(getServices("en").map((service) => [service.slug, service.name]));

/** Every paid booking, by tab, with search. */
export default function DashboardBookingsPage() {
  return <BookingsList serviceNames={serviceNames} />;
}
