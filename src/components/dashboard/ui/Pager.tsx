"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../DashboardShell";

/** The page sizes on offer; the first is the default. */
export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

const isPageSize = (value: unknown): value is PageSize => PAGE_SIZES.includes(Number(value) as PageSize);

/**
 * Which page of a table is shown and how many rows a page holds. The page is
 * kept in the address (`?page=`), so going back returns to it; the size is
 * remembered on this device for this table (`list`). `reset()` goes back to
 * page 1 (when a search or filter changes).
 */
export function usePaging(list: string) {
  const [page, setPageState] = useState(1);
  const [size, setSizeState] = useState<PageSize>(PAGE_SIZES[0]);
  const storageKey = `dashboard:page-size:${list}`;

  const read = useEffectEvent(() => {
    const wanted = Number(new URLSearchParams(window.location.search).get("page"));
    if (Number.isInteger(wanted) && wanted > 1) setPageState(wanted);
    try {
      const kept = Number(window.localStorage.getItem(storageKey));
      if (isPageSize(kept)) setSizeState(kept);
    } catch {
      // Storage blocked: the default size.
    }
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => read());
    return () => cancelAnimationFrame(frame);
  }, []);

  const setPage = (next: number) => {
    setPageState(next);
    const url = new URL(window.location.href);
    if (next > 1) url.searchParams.set("page", String(next));
    else url.searchParams.delete("page");
    window.history.replaceState(null, "", url.toString());
  };
  const setSize = (next: PageSize) => {
    setSizeState(next);
    setPage(1);
    try {
      window.localStorage.setItem(storageKey, String(next));
    } catch {
      // Storage blocked: kept for this visit only.
    }
  };
  return { page, size, offset: (page - 1) * size, setPage, setSize, reset: () => setPage(1) };
}

/** Page numbers to show: the first, the last, and two either side of this one, with gaps ("…") between. */
const numbersFor = (page: number, pages: number): (number | "gap")[] => {
  const wanted = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter((n) => n >= 1 && n <= pages));
  const sorted = [...wanted].sort((a, b) => a - b);
  return sorted.flatMap((n, index) => (index > 0 && n - sorted[index - 1]! > 1 ? (["gap", n] as const) : ([n] as const)));
};

type PagerProps = {
  page: number;
  size: PageSize;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: PageSize) => void;
  className?: string;
};

/**
 * Under a table: rows per page (25, 50, 100), "51–100 of 1,240", and the
 * pages (previous, numbers with gaps, next). On phones the numbers become
 * "Page 3 of 25". Nothing when there's nothing to show.
 */
export function Pager({ page, size, total, onPage, onSize, className }: PagerProps) {
  const { content } = useDashboard();
  const c = content.common;
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / size));
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const arrow = "grid size-9 place-items-center rounded-full border border-border bg-surface text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40";
  const go = (next: number) => {
    onPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <nav aria-label={c.pages} className={cn("mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 text-sm", className)}>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-muted">
          <span>{c.rowsPerPage}</span>
          <span className="relative inline-flex">
            <select
              value={size}
              onChange={(event) => onSize(Number(event.target.value) as PageSize)}
              className="h-9 cursor-pointer appearance-none rounded-full border border-border bg-surface pl-3 pr-7 text-base font-medium tabular-nums text-fg transition-colors hover:border-accent-ink/50 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm dark:[color-scheme:dark]"
            >
              {PAGE_SIZES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
          </span>
        </label>
        <span className="tabular-nums text-muted">
          {fillTemplate(c.range, { from: from.toLocaleString("en-IN"), to: to.toLocaleString("en-IN"), total: total.toLocaleString("en-IN") })}
        </span>
      </div>
      {pages > 1 ? (
        <div className="flex items-center gap-1.5">
          <button type="button" className={arrow} onClick={() => go(page - 1)} disabled={page <= 1} aria-label={c.previous}>
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <span className="px-2 tabular-nums text-muted sm:hidden">{fillTemplate(c.pageOf, { page, pages })}</span>
          <ol className="hidden items-center gap-1 sm:flex">
            {numbersFor(page, pages).map((item, index) =>
              item === "gap" ? (
                <li key={`gap-${index}`} aria-hidden className="px-1 text-muted">
                  …
                </li>
              ) : (
                <li key={item}>
                  <button
                    type="button"
                    onClick={() => go(item)}
                    aria-current={item === page ? "page" : undefined}
                    aria-label={fillTemplate(c.goTo, { page: item })}
                    className={cn(
                      "h-9 min-w-9 rounded-full px-2 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      item === page ? "bg-primary text-on-primary" : "text-fg hover:bg-subtle",
                    )}
                  >
                    {item.toLocaleString("en-IN")}
                  </button>
                </li>
              ),
            )}
          </ol>
          <button type="button" className={arrow} onClick={() => go(page + 1)} disabled={page >= pages} aria-label={c.next}>
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </nav>
  );
}
