import { getPublicEnv } from "@/config/env";
import { meSnapshot, parseMe } from "@/lib/account/me";
import type { PaymentProblemRequest } from "@/types";
import { trafficSource, visitPath } from "./visits";

/**
 * The website's side of Insights (docs/dashboard/SKILL.md → Insights): one
 * small text request per page after it has loaded (the visitor counter), and
 * what only the browser sees about a payment window. Both go with
 * `sendBeacon` (no waiting, no CORS preflight) and never throw. No cookies:
 * where the visitor came from is kept for this tab's visit only
 * (`sessionStorage`), and the backend keeps a daily hash, never the address.
 */

const SOURCE_KEY = "vl-src";

/** Where this visit came from (worked out on its first page, then kept for the tab), for the counter and the booking. */
export const visitSource = (): string | null => {
  try {
    const kept = window.sessionStorage.getItem(SOURCE_KEY);
    if (kept) return kept;
    const source = trafficSource(window.location.search, document.referrer, window.location.host);
    if (source) window.sessionStorage.setItem(SOURCE_KEY, source);
    return source;
  } catch {
    return null;
  }
};

/** Siddhesh and his team (noted on this device when they sign in), test browsers and Do Not Track aren't counted. */
const skipped = (): boolean => {
  try {
    if (navigator.webdriver || navigator.doNotTrack === "1") return true;
    return parseMe(meSnapshot())?.staff === true;
  } catch {
    return true;
  }
};

const beacon = (path: string, body: object): void => {
  try {
    const url = `${getPublicEnv().apiUrl}${path}`;
    const blob = new Blob([JSON.stringify(body)], { type: "text/plain" });
    if (navigator.sendBeacon?.(url, blob)) return;
    void fetch(url, { method: "POST", body: blob, keepalive: true, mode: "no-cors" }).catch(() => undefined);
  } catch {
    // Counting never gets in the way.
  }
};

/** Counts a page view (our own pages only). */
export const sendVisit = (pathname: string): void => {
  const path = visitPath(pathname);
  if (!path || skipped()) return;
  beacon("/visit", { path, source: visitSource() ?? "direct" });
};

/** Tells the backend the payment window closed without paying, or never opened (Insights → Payment problems). */
export const reportPaymentProblem = (problem: Omit<PaymentProblemRequest, "attempt"> & { attempt?: string }): void => {
  const attempt = problem.attempt ?? (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  beacon("/payments/problem", { ...problem, attempt, reason: problem.reason?.slice(0, 200) });
};
