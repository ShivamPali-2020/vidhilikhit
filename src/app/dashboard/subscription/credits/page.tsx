import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { GiveCredits } from "@/components/dashboard/plans/GiveCredits";
import type { PlanService } from "@/components/dashboard/plans/PlanEditor";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().credits.title };

/** Give a client credits without a plan (`?email=` starts with that client). Owners and the team: the team gives complimentary ones. */
export default function DashboardGiveCreditsPage() {
  const services: PlanService[] = getServices("en").map((service) => ({ slug: service.slug, name: service.name, priceInr: service.priceInr, combo: Boolean(service.combo) }));
  return <GiveCredits services={services} />;
}
