"use client";

import { ChartColumn, RotateCw } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { loadInsights } from "@/lib/dashboard/insights-data";
import { istDay, PERIODS, periodRange, type PeriodKey } from "@/lib/insights/periods";
import { formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { InsightsData, InsightsTab } from "@/types";
import { useDashboard } from "../DashboardShell";
import { ChoiceChips, PageHeader } from "../ui/controls";
import { PaymentsTab } from "./PaymentsTab";
import { BookingsTab, ClientsTab, MoneyTab, OverviewTab, PlansTab, WebsiteTab } from "./tabs";

const TABS: readonly InsightsTab[] = ["overview", "bookings", "money", "clients", "website", "plans", "payments"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Load = { key: string; status: "loading" } | { key: string; status: "error" } | { key: string; status: "ready"; data: InsightsData[InsightsTab] };

const money = (paise: number) => formatPaise(paise, "en");

/**
 * Insights (`/dashboard/insights/`; docs/dashboard/SKILL.md → Insights): how
 * the practice is doing over a period (this month by default), compared with
 * the same stretch before. One tab at a time, each one database call that
 * returns the totals (never the rows); a tab already seen for a period isn't
 * asked for again. The tab and period stay in the address (`?tab=`,
 * `?period=`, `?from=&to=`), so the owners' "trouble paying" email opens
 * Payment problems. The team sees everything but money.
 */
export function InsightsPage({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content, isOwner } = useDashboard();
  const w = content.insights;
  const tabs = TABS.filter((tab) => isOwner || tab !== "money");
  const [tab, setTab] = useState<InsightsTab>("overview");
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [now] = useState(() => Date.now());
  const [custom, setCustom] = useState(() => ({ from: istDay(now - 29 * 86_400_000), to: istDay(now) }));
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, InsightsData[InsightsTab]>());
  const [load, setLoad] = useState<Load>({ key: "", status: "loading" });

  const range = useMemo(() => periodRange(period, now, custom), [period, now, custom]);
  const key = `${tab}|${range.from}|${range.to}`;

  const readAddress = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    const wantedTab = tabs.find((item) => item === params.get("tab"));
    if (wantedTab) setTab(wantedTab);
    const wantedPeriod = PERIODS.find((item) => item === params.get("period"));
    if (wantedPeriod) setPeriod(wantedPeriod);
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    if (wantedPeriod === "custom" && DATE.test(from) && DATE.test(to)) setCustom({ from, to });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  const remember = (next: { tab?: InsightsTab; period?: PeriodKey; custom?: { from: string; to: string } }) => {
    const url = new URL(window.location.href);
    const nextPeriod = next.period ?? period;
    const nextCustom = next.custom ?? custom;
    url.searchParams.set("tab", next.tab ?? tab);
    url.searchParams.set("period", nextPeriod);
    if (nextPeriod === "custom") {
      url.searchParams.set("from", nextCustom.from);
      url.searchParams.set("to", nextCustom.to);
    } else {
      url.searchParams.delete("from");
      url.searchParams.delete("to");
    }
    window.history.replaceState(null, "", url.toString());
  };

  useEffect(() => {
    const kept = cache.current.get(key);
    if (kept) {
      setLoad({ key, status: "ready", data: kept });
      return;
    }
    let active = true;
    setLoad({ key, status: "loading" });
    loadInsights(tab, range).then(
      (data) => {
        cache.current.set(key, data);
        if (active) setLoad({ key, status: "ready", data });
      },
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, tab, range, attempt]);

  const chooseTab = (next: InsightsTab) => {
    setTab(next);
    remember({ tab: next });
  };
  const choosePeriod = (next: PeriodKey) => {
    setPeriod(next);
    remember({ period: next });
  };
  const chooseDate = (which: "from" | "to", value: string) => {
    if (!DATE.test(value)) return;
    const next = { ...custom, [which]: value };
    setCustom(next);
    remember({ custom: next });
  };

  const current = load.key === key ? load : null;
  const view = (): ReactNode => {
    if (current === null || current.status === "loading") {
      return (
        <p role="status" className="py-20 text-center text-muted">
          {w.loading}
        </p>
      );
    }
    if (current.status === "error") {
      return (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{w.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {w.retry}
          </Button>
        </div>
      );
    }
    const props = { range, serviceNames, money };
    const data = current.data;
    switch (tab) {
      case "overview":
        return <OverviewTab {...props} data={data as InsightsData["overview"]} />;
      case "bookings":
        return <BookingsTab {...props} data={data as InsightsData["bookings"]} />;
      case "money":
        return <MoneyTab {...props} data={data as InsightsData["money"]} />;
      case "clients":
        return <ClientsTab {...props} data={data as InsightsData["clients"]} />;
      case "website":
        return <WebsiteTab {...props} data={data as InsightsData["website"]} />;
      case "plans":
        return <PlansTab {...props} data={data as InsightsData["plans"]} />;
      case "payments":
        return <PaymentsTab {...props} data={data as InsightsData["payments"]} />;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <ChartColumn className="size-7 text-accent-ink" aria-hidden />
            {w.title}
          </span>
        }
        text={w.text}
      />

      <div className="space-y-3 rounded-3xl border border-border/85 bg-surface p-4 sm:p-5">
        <ChoiceChips label={w.period} value={period} onChange={choosePeriod} choices={PERIODS.map((value) => ({ value, label: w.periods[value] }))} />
        {period === "custom" ? (
          <div className="flex flex-wrap items-end gap-3">
            {(["from", "to"] as const).map((which) => (
              <label key={which} className="flex flex-col gap-1 text-xs font-medium text-muted">
                {w[which]}
                <input
                  type="date"
                  value={custom[which]}
                  max={istDay(now)}
                  onChange={(event) => chooseDate(which, event.target.value)}
                  className="h-10 rounded-xl border border-border bg-bg px-3 text-sm text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </label>
            ))}
          </div>
        ) : null}
        <p className="text-xs text-muted">{w.compare[period]}</p>
      </div>

      <div role="tablist" aria-label={w.tabsLabel} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={item === tab}
            onClick={() => chooseTab(item)}
            className={cn(
              "h-10 shrink-0 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              item === tab ? "bg-primary text-on-primary" : "text-muted hover:bg-subtle hover:text-fg",
            )}
          >
            {w.tabs[item]}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={w.tabs[tab]}>
        {view()}
      </div>

      <details className="rounded-3xl border border-dashed border-border px-5 py-4 text-sm text-muted">
        <summary className="cursor-pointer font-medium text-fg">{w.about}</summary>
        <p className="mt-2 max-w-prose leading-relaxed">{w.aboutText}</p>
      </details>
    </div>
  );
}
