"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { sendVisit } from "@/lib/insights/beacon";

/**
 * Counts each page view for Insights (`sendVisit`), once the page is idle so
 * it never competes with loading it. Renders nothing; the website's layout
 * only (never the dashboard).
 */
export function VisitCounter() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => sendVisit(pathname), { timeout: 4000 });
    return () => cancel(handle);
  }, [pathname]);
  return null;
}
