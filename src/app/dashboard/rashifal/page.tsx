import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { RashifalPage } from "@/components/dashboard/rashifal/RashifalPage";
import { getDictionary } from "@/lib/i18n/dictionary";

export const metadata: Metadata = { title: getDashboardContent().rashifal.title };

/** Siddhesh's own readings, and the sentences the calculated readings use. */
export default async function DashboardRashifalPage() {
  const { horoscope } = await getDictionary("en");
  return <RashifalPage labels={horoscope} />;
}
