import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { ReviewsPage, type SeedReview } from "@/components/dashboard/reviews/ReviewsPage";
import reviewsFile from "@/content/reviews.json";
import { getServices } from "@/lib/catalog/get-catalog";
import { reviewsFileSchema } from "@/lib/catalog/schemas";

export const metadata: Metadata = { title: getDashboardContent().reviews.title };

/** Consultation names for the review cards (English). */
const services = getServices("en").map((service) => ({ slug: service.slug, name: service.name }));

/** The real reviews in the website's files (never the sample placeholders), to bring into the dashboard. */
const seed: SeedReview[] = reviewsFileSchema
  .parse(reviewsFile)
  .reviews.filter((review) => !review.sample)
  .map(({ name, text, lang, service, place, highlights }) => ({ name, text, lang, service, place, highlights }));

/** Client reviews: waiting, on the website, hidden. */
export default function DashboardReviewsPage() {
  return <ReviewsPage services={services} seed={seed} />;
}
