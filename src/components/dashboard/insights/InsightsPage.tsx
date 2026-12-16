"use client";

import { ChartColumn, RotateCw } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { loadAttention, loadInsights, loadPulse, saveMoneyGoal } from "@/lib/dashboard/insights-data";
import { istDay, PERIODS, periodRange, type PeriodKey } from "@/lib/insights/periods";
import { formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AttentionItem, InsightsData, InsightsTab, PulseInsights, RowsList } from "@/types";
import { useDashboard } from "../DashboardShell";
import { PageHeader } from "../ui/controls";
import { Attention, type AttentionAction } from "./command/Attention";
import { DrillPanel, type Drill } from "./command/DrillPanel";
import { PeriodBar } from "./command/PeriodBar";
import { PulseBand, PulseSkeleton } from "./command/PulseBand";
import { JourneyTab } from "./journey/JourneyTab";
import { PaymentsTab } from "./PaymentsTab";
import { BookingsTab, ClientsTab, MoneyTab, OverviewTab, PlansTab } from "./tabs";
import { ConsultationsTab } from "./consultations/ConsultationsTab";
import { RevenueTab } from "./revenue/RevenueTab";
import { WebsiteTab } from "./website/WebsiteTab";

const TABS: readonly InsightsTab[] = ["journey", "website", "revenue", "consultations", "overview", "bookings", "money", "clients", "plans", "payments"];
/** Tabs that load themselves (their own filters, drill-downs and placeholders). */
const OWN_LOAD = ["journey", "website", "revenue", "consultations"] as const satisfies readonly InsightsTab[];
const loadsItself = (tab: InsightsTab): tab is (typeof OWN_LOAD)[number] => (OWN_LOAD as readonly InsightsTab[]).includes(tab);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Load = { key: string; status: "loading" } | { key: string; status: "error" } | { key: string; status: "ready"; data: InsightsData[InsightsTab] };
type PulseLoad = { key: string; status: "loading" } | { key: string; status: "error" } | { key: string; status: "ready"; data: PulseInsights };
type AttentionLoad = { status: "loading" } | { status: "error" } | { status: "ready"; items: AttentionItem[] };

const DAY = 86_400_000;

const money = (paise: number) => formatPaise(paise, "en");

/**
 * Insights (`/dashboard/insights/`; docs/dashboard/SKILL.md → Insights): how
 * the practice is doing over a period (this month by default), compared with
 * the same stretch before. On top, the command centre: the period bar (stuck
 * while scrolling), Pulse (the headline numbers, On pace for and the period
 * in plain words) and Needs attention; every number opens its list in a side
 * sheet. Then one tab at a time, each one database call that returns the
 * totals (never the rows); a tab or Pulse already seen for a period isn't
 * asked for again until ⟳. The tab and period stay in the address (`?tab=`,
 * `?period=`, `?from=&to=`), so the owners' "trouble paying" email opens
 * Payment problems. The team sees everything but money.
 */
export function InsightsPage({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content, isOwner } = useDashboard();
  const w = content.insights;
  const tabs = TABS.filter((tab) => isOwner || (tab !== "money" && tab !== "revenue"));
  const [tab, setTab] = useState<InsightsTab>("journey");
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [now] = useState(() => Date.now());
  const [custom, setCustom] = useState(() => ({ from: istDay(now - 29 * 86_400_000), to: istDay(now) }));
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, InsightsData[InsightsTab]>());
  const [load, setLoad] = useState<Load>({ key: "", status: "loading" });
  const pulses = useRef(new Map<string, PulseInsights>());
  const [pulse, setPulse] = useState<PulseLoad>({ key: "", status: "loading" });
  const [pulseAttempt, setPulseAttempt] = useState(0);
  const [attention, setAttention] = useState<AttentionLoad>({ status: "loading" });
  const [attentionAttempt, setAttentionAttempt] = useState(0);
  const [drill, setDrill] = useState<Drill | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  const range = useMemo(() => periodRange(period, now, custom), [period, now, custom]);
  const key = `${tab}|${range.from}|${range.to}`;
  const pulseKey = `${range.from}|${range.to}`;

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
    if (loadsItself(tab)) return;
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

  useEffect(() => {
    const kept = pulses.current.get(pulseKey);
    if (kept) {
      setPulse({ key: pulseKey, status: "ready", data: kept });
      return;
    }
    let active = true;
    setPulse({ key: pulseKey, status: "loading" });
    loadPulse(range).then(
      (data) => {
        pulses.current.set(pulseKey, data);
        if (active) setPulse({ key: pulseKey, status: "ready", data });
      },
      () => active && setPulse({ key: pulseKey, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [pulseKey, range, pulseAttempt]);

  useEffect(() => {
    let active = true;
    loadAttention().then(
      (data) => active && setAttention({ status: "ready", items: data.items }),
      () => active && setAttention({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attentionAttempt]);

  /** ⟳: forget what was kept and ask for the numbers again. */
  const refresh = () => {
    cache.current.clear();
    pulses.current.clear();
    setAttention({ status: "loading" });
    setAttempt((value) => value + 1);
    setPulseAttempt((value) => value + 1);
    setAttentionAttempt((value) => value + 1);
  };

  /** Saves this month's goal, shows it at once, then asks for On pace for again quietly. */
  const saveGoal = async (paise: number | null) => {
    const goal = await saveMoneyGoal(paise);
    const at = pulseKey;
    setPulse((current) => (current.status === "ready" && current.key === at && current.data.pace ? { ...current, data: { ...current.data, pace: { ...current.data.pace, goal } } } : current));
    pulses.current.delete(at);
    loadPulse(range).then(
      (data) => {
        pulses.current.set(at, data);
        setPulse((current) => (current.key === at ? { key: at, status: "ready", data } : current));
      },
      () => undefined,
    );
  };

  const openList = (list: RowsList) => setDrill({ list, range: { from: range.from, to: range.to } });

  const act = (action: AttentionAction) => {
    if (action.kind === "list") {
      setDrill({ list: action.list, range: { from: istDay(now - (action.days - 1) * DAY), to: istDay(now) } });
    } else if (action.kind === "tab") {
      chooseTab(action.tab);
      tabsRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    }
  };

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
  const currentPulse = pulse.key === pulseKey ? pulse : null;
  const busy = currentPulse?.status === "loading" || attention.status === "loading" || current?.status === "loading";

  const pulseView = (): ReactNode => {
    if (currentPulse === null || currentPulse.status === "loading") return <PulseSkeleton />;
    if (currentPulse.status === "error") {
      return (
        <div role="alert" className="rounded-[2rem] bg-brand-indigo p-6 text-center text-brand-ivory">
          <p>{w.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setPulseAttempt((value) => value + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {w.retry}
          </Button>
        </div>
      );
    }
    return <PulseBand pulse={currentPulse.data} attention={attention.status === "ready" ? attention.items : []} money={money} onOpen={openList} onGoal={saveGoal} />;
  };

  const view = (): ReactNode => {
    if (tab === "journey") return <JourneyTab range={range} serviceNames={serviceNames} cache={cache} attempt={attempt} onDrill={setDrill} />;
    if (tab === "website") return <WebsiteTab range={range} cache={cache} attempt={attempt} money={money} onDrill={setDrill} />;
    if (tab === "revenue") return <RevenueTab range={range} serviceNames={serviceNames} cache={cache} attempt={attempt} money={money} onDrill={setDrill} />;
    if (tab === "consultations") return <ConsultationsTab range={range} serviceNames={serviceNames} cache={cache} attempt={attempt} money={money} onDrill={setDrill} />;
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

      <PeriodBar period={period} custom={custom} today={istDay(now)} busy={busy} onPeriod={choosePeriod} onDate={chooseDate} onRefresh={refresh} />

      {pulseView()}

      <Attention items={attention.status === "ready" ? attention.items : []} loading={attention.status === "loading"} failed={attention.status === "error"} onAct={act} />

      <div ref={tabsRef} role="tablist" aria-label={w.tabsLabel} className="-mx-1 flex scroll-mt-36 gap-1 overflow-x-auto px-1 pb-1 lg:scroll-mt-24">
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

      {drill ? <DrillPanel key={JSON.stringify(drill)} drill={drill} serviceNames={serviceNames} onClose={() => setDrill(null)} /> : null}
    </div>
  );
}
