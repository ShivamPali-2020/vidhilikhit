"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import { Button } from "@/components/common/Button";
import type { InsightsData, InsightsTab } from "@/types";
import { useDashboard } from "../../DashboardShell";

/** The page's kept answers, by tab, period and filters (cleared by ⟳). */
export type TabCache = RefObject<Map<string, InsightsData[InsightsTab]>>;

type Load<T> = { key: string; status: "error" | "ready"; data: T | null };

/**
 * A tab that loads itself: one call per `key` (the tab, its period and
 * filters), kept in the page's `cache` until ⟳ (`attempt` changes). While the
 * next answer loads, the last one stays on screen (`loading`, shown dimmed);
 * `failed` with `again()` to ask once more.
 */
export function useTabData<T extends InsightsData[InsightsTab]>(key: string, load: () => Promise<T>, cache: TabCache, attempt: number) {
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<Load<T>>({ key: "", status: "ready", data: null });
  const ask = useEffectEvent(load);

  useEffect(() => {
    let active = true;
    const kept = cache.current.get(key) as T | undefined;
    (kept ? Promise.resolve(kept) : ask()).then(
      (data) => {
        cache.current.set(key, data);
        if (active) setState({ key, status: "ready", data });
      },
      () => active && setState((previous) => ({ key, status: "error", data: previous.data })),
    );
    return () => {
      active = false;
    };
  }, [key, cache, attempt, retry]);

  const loading = state.key !== key;
  return {
    data: state.data,
    loading,
    failed: !loading && state.status === "error",
    again: () => {
      setState((previous) => ({ ...previous, key: "" }));
      setRetry((value) => value + 1);
    },
  };
}

/** A tab that couldn't load: the whole card (`full`, nothing to show yet) or a bar above what's still showing. */
export function TabFailed({ full = false, onRetry }: { full?: boolean; onRetry: () => void }) {
  const { content } = useDashboard();
  const w = content.insights;
  if (full) {
    return (
      <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
        <p className="text-fg">{w.error}</p>
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          <RotateCw className="size-4" aria-hidden />
          {w.retry}
        </Button>
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
      <span className="text-fg">{w.error}</span>
      <Button variant="secondary" className="h-9 px-4" onClick={onRetry}>
        <RotateCw className="size-4" aria-hidden />
        {w.retry}
      </Button>
    </div>
  );
}
