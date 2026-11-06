"use client";

import { Loader2 } from "lucide-react";
import { fillTemplate } from "@/lib/format";
import { useDashboard } from "../DashboardShell";

type LoadMoreProps = {
  /** Rows shown now. */
  shown: number;
  /** How many there are in all, when known (a search through bookings doesn't count them). */
  total?: number | null;
  /** More to load. */
  more: boolean;
  loading: boolean;
  onMore: () => void;
};

/**
 * Under a long list: "Showing 50 of 1,240" and **Load more**, which adds the
 * next page (docs/dashboard/SKILL.md → Long lists). Nothing when it all fits.
 */
export function LoadMore({ shown, total = null, more, loading, onMore }: LoadMoreProps) {
  const { content } = useDashboard();
  const c = content.common;
  if (!more && (total === null || total <= shown)) return null;
  return (
    <div className="mt-3 flex flex-col items-center gap-2 text-center">
      {total !== null ? (
        <p className="text-xs tabular-nums text-muted">{fillTemplate(c.showing, { shown: shown.toLocaleString("en-IN"), total: total.toLocaleString("en-IN") })}</p>
      ) : null}
      {more ? (
        <button
          type="button"
          onClick={onMore}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
        >
          {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {loading ? c.loadingMore : c.loadMore}
        </button>
      ) : null}
    </div>
  );
}
