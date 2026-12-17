"use client";

import { useEffect, useState } from "react";
import { loadLive } from "@/lib/dashboard/insights-data";
import { LIVE_REFRESH_MS } from "@/lib/insights/live";
import type { LiveInsights } from "@/types";

/** Who's on the website now: loading, the last answer (with when it came, and whether the latest ask failed), or an error before any answer. */
export type LiveState = { status: "loading" } | { status: "error" } | { status: "ready"; data: LiveInsights; at: number; failed: boolean };

/**
 * Asks who's on the website now (`insights_live()`), then every 15 seconds
 * while the dashboard tab is showing, and at once when it shows again. No
 * Realtime connection: one small read each time. A failed ask keeps the last
 * answer on screen (`failed`) and tries again at the next tick.
 */
export function useLive(): LiveState {
  const [state, setState] = useState<LiveState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      loadLive().then(
        (data) => active && setState({ status: "ready", data, at: Date.now(), failed: false }),
        () => active && setState((previous) => (previous.status === "ready" ? { ...previous, failed: true } : { status: "error" })),
      );
    };
    const onShow = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    const timer = window.setInterval(load, LIVE_REFRESH_MS);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);

  return state;
}
