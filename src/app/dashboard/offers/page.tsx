import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";
import { OffersPage } from "@/components/dashboard/offers/OffersPage";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().offers.title };

/** The consultations' English names, for "Career consultation, Match making" in the list. */
const serviceNames = Object.fromEntries(getServices("en").map((service) => [service.slug, service.name]));

/** Every offer: running, coming up and ended (owners only). */
export default function DashboardOffersPage() {
  return (
    <OwnerOnly>
      <OffersPage serviceNames={serviceNames} />
    </OwnerOnly>
  );
}
