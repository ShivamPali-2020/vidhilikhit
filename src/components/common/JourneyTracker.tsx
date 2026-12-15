"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startJourney, trackView } from "@/lib/insights/tracker";

/**
 * Insights' tracking on the website (docs/dashboard/SKILL.md → Insights →
 * Tracking): starts it once (WhatsApp and phone taps, sending when the page
 * is hidden) and notes each page viewed once the page is idle, so it never
 * competes with loading it. `refLine` is the words before a WhatsApp
 * message's ref ("Ref {ref}"). Renders nothing; the website's layout only
 * (never the dashboard).
 */
export function JourneyTracker({ refLine }: { refLine: string }) {
  const pathname = usePathname();
  useEffect(() => {
    startJourney(refLine);
  }, [refLine]);
  useEffect(() => {
    if (!pathname) return;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => trackView(pathname), { timeout: 4000 });
    return () => cancel(handle);
  }, [pathname]);
  return null;
}
