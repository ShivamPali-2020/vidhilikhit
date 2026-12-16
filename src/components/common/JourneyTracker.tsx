"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startJourney, trackView } from "@/lib/insights/tracker";

/**
 * Insights' tracking on the website (docs/dashboard/SKILL.md → Insights →
 * Tracking): starts it once (WhatsApp and phone taps, sending when the page
 * is hidden) and notes each page viewed once the page is idle, so it never
 * competes with loading it (the first also reads the link's tags and takes
 * them out of the address bar). `refLine` and `sourceLine` are the last line
 * of a WhatsApp message from a booking button ("Website code: {ref}") and
 * from any other ("Source: website"); `codeLine` the line above it in a
 * booking button's when the link brought an offer code ("Offer code: {code}").
 * Renders nothing; the website's layout only (never the dashboard).
 */
export function JourneyTracker({ refLine, sourceLine, codeLine }: { refLine: string; sourceLine: string; codeLine: string }) {
  const pathname = usePathname();
  useEffect(() => {
    startJourney({ ref: refLine, source: sourceLine, code: codeLine });
  }, [refLine, sourceLine, codeLine]);
  useEffect(() => {
    if (!pathname) return;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => trackView(pathname), { timeout: 4000 });
    return () => cancel(handle);
  }, [pathname]);
  return null;
}
