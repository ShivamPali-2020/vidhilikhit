import type { Metadata } from "next";
import { CalendarPage } from "@/components/dashboard/calendar/CalendarPage";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getServices } from "@/lib/catalog/get-catalog";
import { getAstroNames } from "@/lib/content/get-astro-content";

export const metadata: Metadata = { title: getDashboardContent().calendarPage.title };

const serviceNames = Object.fromEntries(getServices("en").map((service) => [service.slug, service.name]));

/** The bookings as a calendar, with Google Calendar, time off and the day's tithi (docs/dashboard/SKILL.md → Calendar). */
export default async function DashboardCalendarPage() {
  const { tithis, purnima, amavasya, pakshas, nakshatras } = await getAstroNames("en");
  return <CalendarPage serviceNames={serviceNames} astroNames={{ tithis, purnima, amavasya, pakshas, nakshatras }} />;
}
