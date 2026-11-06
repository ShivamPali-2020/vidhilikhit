"use client";

import { Check, CreditCard, Loader2, RotateCw } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { gatewayName } from "@/lib/payments/names";
import { cn } from "@/lib/utils/cn";
import type { PaymentGatewayInfo, PaymentGatewaysResponse, PaymentProviderId } from "@/types";
import { useDashboard } from "../DashboardShell";
import { useToast } from "../ui/Toaster";

type Load = { status: "loading" } | { status: "error"; notSetUp: boolean } | { status: "ready"; data: PaymentGatewaysResponse };

/**
 * Settings → **Online payments** (owners): which gateway new bookings and
 * payment links go through. Razorpay holds the client's money until Siddhesh
 * confirms (a request he doesn't take costs nothing); Cashfree charges at
 * once and refunds those in full (its fee may stay). Each shows whether its
 * keys are set on the backend and whether they're test or live keys; one
 * without keys can't be chosen. Switching asks first, and bookings already
 * paid keep their gateway for confirming and refunds.
 */
export function PaymentGateway() {
  const { content, token } = useDashboard();
  const t = content.settings.payments;
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState<PaymentProviderId | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.paymentGateways(token).then(
      (data) => active && setLoad({ status: "ready", data }),
      (error: unknown) => active && setLoad({ status: "error", notSetUp: error instanceof ApiError && error.code === "not_configured" }),
    );
    return () => {
      active = false;
    };
  }, [token, attempt]);

  const choose = async (id: PaymentProviderId) => {
    setSaving(true);
    try {
      const data = await api.choosePaymentGateway(id, token);
      setLoad({ status: "ready", data });
      setAsking(null);
      toast({ text: fillTemplate(t.switched, { gateway: gatewayName(id) }) });
    } catch (error) {
      toast({ text: error instanceof ApiError && error.code === "not_configured" ? t.notConfigured : content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const card = (gateway: PaymentGatewayInfo, current: PaymentProviderId) => {
    const inUse = gateway.id === current;
    const name = gatewayName(gateway.id);
    return (
      <li key={gateway.id}>
        <button
          type="button"
          role="radio"
          aria-checked={inUse}
          disabled={!gateway.configured || inUse || saving}
          onClick={() => setAsking(gateway.id)}
          className={cn(
            "w-full rounded-2xl border p-4 text-left transition-colors",
            inUse ? "border-primary bg-primary/[0.04]" : "border-border",
            gateway.configured && !inUse ? "hover:border-accent-ink/50" : "",
            !gateway.configured && "opacity-70",
          )}
        >
          <span className="flex flex-wrap items-center gap-2">
            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", inUse ? "border-primary bg-primary text-on-primary" : "border-border")} aria-hidden>
              {inUse ? <Check className="size-3" /> : null}
            </span>
            <span className="font-semibold text-fg">{name}</span>
            {inUse ? <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">{t.inUse}</span> : null}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                !gateway.configured
                  ? "bg-subtle text-muted"
                  : gateway.live
                    ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200"
                    : "bg-brand-gold/20 text-accent-ink",
              )}
            >
              {!gateway.configured ? t.noKeys : gateway.live ? t.live : t.test}
            </span>
          </span>
          <span className="mt-2 block text-sm text-muted">{gateway.canHold ? t.holds : t.charges}</span>
        </button>
      </li>
    );
  };

  return (
    <section className="rounded-3xl border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <CreditCard className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-semibold text-fg">{t.title}</h2>
          <p className="mt-0.5 text-sm text-muted">{t.text}</p>
        </div>
      </div>

      {load.status === "loading" ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t.loading}
        </p>
      ) : load.status === "error" ? (
        <div role="alert" className="mt-4">
          <p className="text-sm text-fg">{load.notSetUp ? t.notSetUp : t.error}</p>
          {!load.notSetUp ? (
            <Button variant="secondary" className="mt-3 h-9 px-4" onClick={() => setAttempt((count) => count + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <ul role="radiogroup" aria-label={t.title} className="mt-4 space-y-2">
            {load.data.gateways.map((gateway) => card(gateway, load.data.current))}
          </ul>
          <AnimatePresence>
            {asking ? (
              <m.div role="alertdialog" aria-label={fillTemplate(t.confirm, { gateway: gatewayName(asking) })} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-accent/10 p-3 pl-4">
                <p className="text-sm text-fg">{fillTemplate(t.confirm, { gateway: gatewayName(asking) })}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="ghost" className="h-9 px-3" onClick={() => setAsking(null)}>
                    {t.keep}
                  </Button>
                  <Button className="h-9 px-4" disabled={saving} onClick={() => void choose(asking)}>
                    {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {fillTemplate(t.yes, { gateway: gatewayName(asking) })}
                  </Button>
                </div>
              </m.div>
            ) : null}
          </AnimatePresence>
          <p className="mt-3 text-xs text-muted">{t.existing}</p>
          {load.data.changedAt ? (
            <p className="mt-1 text-xs text-muted">{fillTemplate(t.changed, { who: load.data.changedBy ?? t.someone, time: formatDateTime(load.data.changedAt, "en", "Asia/Kolkata") })}</p>
          ) : null}
        </>
      )}
    </section>
  );
}
