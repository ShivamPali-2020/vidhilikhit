"use client";

import { Activity, CircleSlash, Loader2, RotateCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { api, ApiError } from "@/lib/api/client";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { gatewayName } from "@/lib/payments/names";
import { cn } from "@/lib/utils/cn";
import type { PaymentHealth, PaymentsHealthResponse } from "@/types";
import { useDashboard } from "../DashboardShell";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; data: PaymentsHealthResponse };

/**
 * Settings → **Gateway status** (owners; docs/booking-payments/SKILL.md →
 * Health check): pings every payment gateway live (`GET /admin/payments/health`,
 * an authenticated probe that moves no money) and shows which are **Up**,
 * **Down** or have **No keys**, with the round-trip time and which one new
 * orders use — so Siddhesh can tell at a glance if Cashfree is down and switch
 * in the card above. Checks on open and on **Check now**.
 */
export function GatewayHealth() {
  const { content, token } = useDashboard();
  const t = content.settings.payments.health;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [checking, setChecking] = useState(false);

  const check = useCallback(
    (initial = false) => {
      if (initial) setLoad({ status: "loading" });
      setChecking(true);
      return api.paymentsHealth(token).then(
        (data) => setLoad({ status: "ready", data }),
        (error: unknown) => {
          // Owners-only or not set up: leave the card quiet rather than shouting.
          if (error instanceof ApiError && (error.status === 403 || error.code === "not_configured")) setLoad({ status: "ready", data: { ok: true, current: "cashfree", checkedAt: "", gateways: [] } });
          else setLoad({ status: "error" });
        },
      ).finally(() => setChecking(false));
    },
    [token],
  );

  useEffect(() => {
    let active = true;
    void api.paymentsHealth(token).then(
      (data) => active && setLoad({ status: "ready", data }),
      (error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && (error.status === 403 || error.code === "not_configured")) setLoad({ status: "ready", data: { ok: true, current: "cashfree", checkedAt: "", gateways: [] } });
        else setLoad({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [token]);

  // Nothing to show (not an owner, or no gateways known): stay out of the way.
  if (load.status === "ready" && load.data.gateways.length === 0) return null;

  return (
    <section className="rounded-3xl border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <Activity className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-fg">{t.title}</h2>
          <p className="mt-0.5 text-sm text-muted">{t.text}</p>
        </div>
      </div>

      {load.status === "loading" ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t.checking}
        </p>
      ) : load.status === "error" ? (
        <div role="alert" className="mt-4">
          <p className="text-sm text-fg">{t.error}</p>
          <Button variant="secondary" className="mt-3 h-9 px-4" onClick={() => void check(true)}>
            <RotateCw className="size-4" aria-hidden />
            {t.retry}
          </Button>
        </div>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {load.data.gateways.map((gateway) => (
              <GatewayRow key={gateway.id} gateway={gateway} current={gateway.id === load.data.current} labels={t} />
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {load.data.checkedAt ? <p className="text-xs text-muted">{fillTemplate(t.checkedAt, { time: formatDateTime(load.data.checkedAt, "en", "Asia/Kolkata") })}</p> : <span />}
            <Button variant="secondary" className="h-9 px-4" disabled={checking} onClick={() => void check()}>
              {checking ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RotateCw className="size-4" aria-hidden />}
              {checking ? t.checking : t.check}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** One gateway's health: a status dot, its name, in-use mark, live/test, latency, and any message. */
function GatewayRow({ gateway, current, labels }: { gateway: PaymentHealth; current: boolean; labels: { up: string; down: string; noKeys: string; inUse: string; live: string; test: string; latency: string } & Record<string, string> }) {
  const state = !gateway.configured ? "noKeys" : gateway.ok ? "up" : "down";
  const dot = state === "up" ? "bg-emerald-500" : state === "down" ? "bg-rose-500" : "bg-subtle";
  const label = state === "up" ? labels.up : state === "down" ? labels.down : labels.noKeys;
  const labelTone = state === "up" ? "text-emerald-800 dark:text-emerald-200" : state === "down" ? "text-rose-800 dark:text-rose-300" : "text-muted";
  return (
    <li className={cn("rounded-2xl border p-3.5", current ? "border-primary bg-primary/[0.04]" : "border-border")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className={cn("size-2.5 shrink-0 rounded-full", dot, state === "up" && "motion-safe:animate-pulse")} aria-hidden />
        <span className="font-semibold text-fg">{gatewayName(gateway.id)}</span>
        <span className={cn("text-sm font-medium", labelTone)}>{label}</span>
        {current ? <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">{labels.inUse}</span> : null}
        {gateway.configured ? (
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", gateway.live ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200" : "bg-brand-gold/20 text-accent-ink")}>
            {gateway.live ? labels.live : labels.test}
          </span>
        ) : null}
        {gateway.ok && gateway.configured ? <span className="ml-auto text-xs tabular-nums text-muted">{fillTemplate(labels.latency, { ms: gateway.latencyMs })}</span> : null}
      </div>
      {!gateway.ok && gateway.message ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
          <CircleSlash className="size-3.5 shrink-0" aria-hidden />
          {gateway.message}
        </p>
      ) : null}
    </li>
  );
}
