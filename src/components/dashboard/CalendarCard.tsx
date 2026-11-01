"use client";

import { CalendarCheck2, CalendarX2, Loader2 } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { GoogleStatusResponse } from "@/types";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";

type Calendar = { status: "loading" } | { status: "off" } | { status: "error" } | ({ status: "ready" } & GoogleStatusResponse);

type GoogleResult = keyof DashboardContent["calendar"]["results"];

const RESULTS: readonly GoogleResult[] = ["connected", "denied", "missing_scope", "failed"];

/**
 * The Google Calendar connection: its busy times are left out of the open
 * times, and confirmed sessions are added to it with a Meet link. Connecting
 * goes through Google's consent page and comes back here with `?google=…`.
 * Only owners connect or change it; team members see how it stands.
 */
export function CalendarCard() {
  const { token, content, isOwner } = useDashboard();
  const c = content.calendar;
  const [calendar, setCalendar] = useState<Calendar>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [connecting, setConnecting] = useState(false);
  const [result, setResult] = useState<GoogleResult | null>(null);

  useEffect(() => {
    let active = true;
    api.googleStatus(token).then(
      (status) => active && setCalendar({ status: "ready", ...status }),
      (error: unknown) => active && setCalendar({ status: error instanceof ApiError && error.status === 503 ? "off" : "error" }),
    );
    return () => {
      active = false;
    };
  }, [token, attempt]);

  // Back from Google: say how it went and tidy `?google=` out of the address.
  const readResult = useEffectEvent(() => {
    const url = new URL(window.location.href);
    const value = url.searchParams.get("google");
    if (!value) return;
    setResult(RESULTS.find((item) => item === value) ?? "failed");
    url.searchParams.delete("google");
    window.history.replaceState(null, "", url.toString());
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readResult());
    return () => cancelAnimationFrame(frame);
  }, []);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = await api.googleConnect(window.location.href, token);
      window.location.assign(url);
    } catch {
      setConnecting(false);
      setResult("failed");
    }
  };

  const disconnect = async () => {
    setConnecting(true);
    try {
      await api.googleDisconnect(token);
    } finally {
      setConnecting(false);
      setCalendar({ status: "loading" });
      setAttempt((count) => count + 1);
    }
  };

  const connected = calendar.status === "ready" && calendar.connected;

  return (
    <section aria-labelledby="calendar-title" className={cn("rounded-3xl border p-5", connected ? "border-border bg-surface" : "border-accent-ink/30 bg-accent/[0.06]")}>
      <div className="flex items-start gap-3">
        {connected ? (
          <CalendarCheck2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
        ) : (
          <CalendarX2 className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
        )}
        <div className="min-w-0">
          <h2 id="calendar-title" className="font-semibold text-fg">
            {c.title}
          </h2>
          <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
            {calendar.status === "loading"
              ? c.loading
              : calendar.status === "off"
                ? c.notSetUp
                : calendar.status === "error"
                  ? c.error
                  : calendar.connected
                    ? fillTemplate(c.connected, { email: calendar.email ?? "" })
                    : c.notConnected}
          </p>
          {result ? (
            <p role="status" className={cn("mt-1 text-sm font-medium", result === "connected" ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300")}>
              {c.results[result]}
            </p>
          ) : null}
        </div>
      </div>
      {calendar.status === "ready" && !isOwner ? <p className="mt-3 text-xs text-muted">{c.ownerOnly}</p> : null}
      {calendar.status === "ready" && isOwner ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant={connected ? "secondary" : "primary"} disabled={connecting} onClick={connect}>
            {connecting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {connecting ? c.opening : connected ? c.reconnect : c.connect}
          </Button>
          {connected ? (
            <Button variant="ghost" disabled={connecting} onClick={disconnect}>
              {c.disconnect}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
