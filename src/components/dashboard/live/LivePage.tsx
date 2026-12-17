"use client";

import { LoaderCircle, Radio, RotateCw, Search, X } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { loadRecentVisitors } from "@/lib/dashboard/insights-data";
import { LIVE_SPANS, spanRange, type LiveSpan } from "@/lib/insights/live";
import { listFoot } from "@/lib/insights/paging";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { useDebounced } from "@/hooks/use-debounced";
import type { RecentVisitorRowItem, RowsPage } from "@/types";
import { useDashboard } from "../DashboardShell";
import { PageHeader, Panel, Segmented, Switch } from "../ui/controls";
import { RecentVisitorLine } from "../insights/command/DrillPanel";
import { Shimmer } from "../insights/kit/parts";
import { useLoadOnView } from "../insights/kit/useLoadOnView";
import { PersonJourneyProvider } from "../insights/person/PersonJourney";
import { LiveDot, LiveLine } from "./LiveLine";
import { useLive } from "./useLive";

const PAGE = 30;
const count = (value: number) => value.toLocaleString("en-IN");

/** Live now: how many are on the website, today's visitors, and everyone on it, refreshed every 15 seconds; rows fade in as people arrive and out as they leave. */
function LiveNow({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const w = content.live;
  const live = useLive();
  const still = useReducedMotion();
  const data = live.status === "ready" ? live.data : null;
  const headline = !data ? w.nowTitle : data.count === 0 ? w.none : data.count === 1 ? w.countOne : fillTemplate(w.count, { count: count(data.count) });

  return (
    <section
      aria-labelledby="live-now"
      className="overflow-hidden rounded-3xl border border-border/85 bg-surface bg-[radial-gradient(60%_80%_at_0%_0%,rgb(16_185_129/0.10),transparent_70%)] bg-no-repeat shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)]"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-5 sm:p-6">
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", data && data.count > 0 ? "bg-emerald-500/15" : "bg-subtle")}>
          {data && data.count > 0 ? <LiveDot className="size-4" /> : <span aria-hidden className="size-3 rounded-full border-2 border-muted/60" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="live-now" className="font-display text-xl font-semibold text-fg sm:text-2xl" aria-live="polite">
            {headline}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {data ? `${data.today === 1 ? w.todayOne : fillTemplate(w.today, { count: count(data.today) })} · ` : ""}
            {w.refresh}
          </p>
        </div>
      </div>

      <div className="border-t border-border/70 px-3 pb-3 pt-2 sm:px-4">
        {live.status === "loading" ? (
          <div role="status" aria-label={w.loading} className="space-y-3 p-2">
            {[0, 1].map((at) => (
              <Shimmer key={at} className="h-14" />
            ))}
          </div>
        ) : live.status === "error" ? (
          <p role="alert" className="p-3 text-sm text-rose-700 dark:text-rose-300">
            {w.error}
          </p>
        ) : live.data.rows.length === 0 ? (
          <p className="p-3 text-sm leading-relaxed text-muted">{w.noneText}</p>
        ) : (
          <>
            <ul className="grid gap-x-4 lg:grid-cols-2">
              <AnimatePresence initial={false}>
                {live.data.rows.map((row) => (
                  <m.li
                    key={row.visitor}
                    layout={!still}
                    initial={still ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={still ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.3 }}
                  >
                    <LiveLine row={row} now={live.at} serviceNames={serviceNames} />
                  </m.li>
                ))}
              </AnimatePresence>
            </ul>
            {live.data.count > live.data.rows.length ? <p className="px-2 pt-2 text-xs text-muted">{fillTemplate(w.more, { count: count(live.data.count - live.data.rows.length) })}</p> : null}
            {live.failed ? (
              <p role="alert" className="px-2 pt-2 text-xs text-rose-700 dark:text-rose-300">
                {w.error}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

type Recent = { key: string; status: "loading" } | { key: string; status: "error" } | { key: string; status: "ready"; page: RowsPage<RecentVisitorRowItem>; more: "idle" | "busy" | "failed" };

/** Recent visitors: today, 7 or 30 days, signed-in clients only or everyone, and a search by name, email or website code; loads more as it's scrolled. */
function RecentVisitors() {
  const { content } = useDashboard();
  const w = content.live.recent;
  const lists = content.insights.command.lists;
  const [span, setSpan] = useState<LiveSpan>("today");
  const [signed, setSigned] = useState(false);
  const [typed, setTyped] = useState("");
  const search = useDebounced(typed.trim());
  const [attempt, setAttempt] = useState(0);
  const key = `${span}|${signed}|${search}|${attempt}`;
  const [state, setState] = useState<Recent>({ key: "", status: "loading" });
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    let active = true;
    const next = spanRange(span, Date.now());
    loadRecentVisitors(next, { source: null, device: null, signed, search }, PAGE).then(
      (page) => {
        if (!active) return;
        setRange(next);
        setState({ key, status: "ready", page, more: "idle" });
      },
      () => active && setState({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, span, signed, search]);

  const current = state.key === key ? state : null;
  const showMore = async () => {
    if (!current || current.status !== "ready" || current.more === "busy" || !range || current.page.rows.length >= current.page.total) return;
    const { page } = current;
    setState({ ...current, more: "busy" });
    try {
      const next = await loadRecentVisitors(range, { source: null, device: null, signed, search }, PAGE, page.rows.length);
      setState({ key, status: "ready", page: { ...next, rows: [...page.rows, ...next.rows] }, more: "idle" });
    } catch {
      setState({ key, status: "ready", page, more: "failed" });
    }
  };
  const foot = current?.status === "ready" ? listFoot(current.page.rows.length, current.page.total, current.more, PAGE) : "none";
  const footRef = useLoadOnView(foot === "auto", current?.status === "ready" ? current.page.rows.length : 0, () => void showMore());

  return (
    <Panel title={w.title} text={w.text}>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Segmented label={w.spansLabel} value={span} onChange={setSpan} options={LIVE_SPANS.map((value) => ({ value, label: w.spans[value] }))} />
          <label className="flex items-center gap-2.5 text-sm text-fg">
            <Switch checked={signed} onChange={setSigned} label={w.signed} />
            <span aria-hidden>{w.signed}</span>
          </label>
          <div className="relative lg:ml-auto lg:w-80">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={w.search}
              aria-label={w.searchLabel}
              maxLength={80}
              className="h-11 w-full rounded-full border border-border bg-bg pl-11 pr-11 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
            {typed ? (
              <button
                type="button"
                onClick={() => setTyped("")}
                aria-label={w.clear}
                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        {current === null || current.status === "loading" ? (
          <div role="status" aria-label={lists.loading} className="grid gap-3 lg:grid-cols-2">
            {[0, 1, 2, 3].map((at) => (
              <Shimmer key={at} className="h-16" />
            ))}
          </div>
        ) : current.status === "error" ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4 text-sm">
            <span className="text-fg">{lists.error}</span>
            <Button variant="secondary" className="h-9 px-4" onClick={() => setAttempt((value) => value + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.insights.retry}
            </Button>
          </div>
        ) : current.page.rows.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{search ? fillTemplate(w.noMatch, { search }) : w.none}</p>
        ) : (
          <>
            <p className="text-xs tabular-nums text-muted">{current.page.total === 1 ? w.totalOne : fillTemplate(w.total, { count: count(current.page.total) })}</p>
            <ul className="grid gap-x-6 lg:grid-cols-2">
              {current.page.rows.map((row) => (
                <RecentVisitorLine key={row.visitor} row={row} />
              ))}
            </ul>
            {foot === "auto" || foot === "busy" || foot === "failed" ? (
              <div ref={footRef} className="flex flex-col items-center gap-2 pb-1 text-center">
                <p className="text-xs tabular-nums text-muted">{fillTemplate(content.common.showing, { shown: count(current.page.rows.length), total: count(current.page.total) })}</p>
                {foot === "busy" ? (
                  <p role="status" className="inline-flex h-9 items-center gap-2 text-sm text-muted">
                    <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
                    {lists.loading}
                  </p>
                ) : (
                  <Button variant="secondary" className="h-9 px-4" onClick={() => void showMore()}>
                    {foot === "failed" ? (
                      <>
                        <RotateCw className="size-4" aria-hidden />
                        {content.insights.retry}
                      </>
                    ) : (
                      lists.more
                    )}
                  </Button>
                )}
              </div>
            ) : foot === "end" ? (
              <p className="text-center text-xs tabular-nums text-muted">{fillTemplate(lists.end, { count: count(current.page.total) })}</p>
            ) : null}
          </>
        )}
      </div>
    </Panel>
  );
}

/**
 * The Live page (`/dashboard/live/`; docs/dashboard/SKILL.md → Live): who's
 * on the website right now (Live now, refreshed every 15 seconds while it
 * shows) and Recent visitors (today, 7 or 30 days; signed-in clients only;
 * search by name, email or website code). Every row opens that person's
 * journey (`PersonJourneyProvider`). Owners and the team; no money in it.
 */
export function LivePage({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const w = content.live;
  return (
    <PersonJourneyProvider serviceNames={serviceNames}>
      <div className="space-y-6">
        <PageHeader
          title={
            <span className="flex items-center gap-2">
              <Radio className="size-7 text-emerald-600 dark:text-emerald-400" aria-hidden />
              {w.title}
            </span>
          }
          text={w.text}
        />
        <LiveNow serviceNames={serviceNames} />
        <RecentVisitors />
      </div>
    </PersonJourneyProvider>
  );
}
