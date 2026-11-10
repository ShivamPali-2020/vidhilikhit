"use client";

import { Check, CreditCard, Loader2, MessageCircle, RotateCw, Send } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { DEFAULT_BOOKING_MODE } from "@/config/features.config";
import { ApiError, api } from "@/lib/api/client";
import { bookingModeOf } from "@/lib/content/booking-mode";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { gatewayName } from "@/lib/payments/names";
import { cn } from "@/lib/utils/cn";
import type { BookingMode, PaymentGatewayInfo, PaymentGatewaysResponse, PaymentProviderId } from "@/types";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { useToast } from "../ui/Toaster";

type Modes = { live: BookingMode; chosen: BookingMode };
type Load = { status: "loading" } | { status: "error"; notSetUp: boolean } | { status: "ready"; data: PaymentGatewaysResponse; modes: Modes };
/** What the owner tapped: WhatsApp, or online through a gateway. */
type Choice = { mode: "whatsapp" } | { mode: "online"; gateway: PaymentProviderId };

/**
 * Settings → **How clients book** (owners; docs/booking-payments/SKILL.md →
 * How clients book):
 * - **WhatsApp**: the Book buttons open WhatsApp and the team adds the
 *   booking (Already paid or Free); no online payments, no new payment links.
 * - **Online with a gateway**: the booking pages, paid through it. Razorpay
 *   holds the money until Siddhesh confirms; Cashfree charges at once and
 *   refunds a request he doesn't take. One without keys can't be chosen.
 *
 * WhatsApp ↔ online is a draft (`booking` in the content store) that goes live
 * with Publish, since the website is built with it; one gateway ↔ another
 * applies at once (`payment_settings`). Bookings already paid keep their
 * gateway, and payment links already sent stay payable until their deadline.
 */
export function HowClientsBook() {
  const { content, token } = useDashboard();
  const t = content.settings.payments;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen, last } = usePublish();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState<Choice | null>(null);
  const [saving, setSaving] = useState(false);

  // Read again after a publish, so "after you publish" turns into what's live.
  const lastPublish = last?.publishedAt ?? null;
  useEffect(() => {
    let active = true;
    Promise.all([api.paymentGateways(token), loadDocuments(["booking"])]).then(
      ([data, [document]]) => {
        const live = bookingModeOf(document?.published) ?? DEFAULT_BOOKING_MODE;
        if (active) setLoad({ status: "ready", data, modes: { live, chosen: bookingModeOf(document?.draft) ?? live } });
      },
      (error: unknown) => active && setLoad({ status: "error", notSetUp: error instanceof ApiError && error.code === "not_configured" }),
    );
    return () => {
      active = false;
    };
  }, [token, attempt, lastPublish]);

  const choiceName = (choice: Choice) => (choice.mode === "whatsapp" ? t.whatsapp : fillTemplate(t.online, { gateway: gatewayName(choice.gateway) }));

  const choose = async (choice: Choice, data: PaymentGatewaysResponse, modes: Modes) => {
    setSaving(true);
    try {
      const gateways = choice.mode === "online" && choice.gateway !== data.current ? await api.choosePaymentGateway(choice.gateway, token) : data;
      const chosen = choice.mode;
      if (chosen !== modes.chosen) {
        await saveDraft("booking", { mode: chosen });
        refreshPublish();
      }
      setLoad({ status: "ready", data: gateways, modes: { ...modes, chosen } });
      setAsking(null);
      if (chosen !== modes.live) {
        toast({ text: fillTemplate(t.savedForPublish, { choice: choiceName(choice) }), action: { label: content.publish.short, run: () => setSheetOpen(true) } });
      } else {
        toast({ text: fillTemplate(t.switched, { choice: choiceName(choice) }) });
      }
    } catch (error) {
      toast({ text: error instanceof ApiError && error.code === "not_configured" ? t.notConfigured : content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  /** One choice as a card: its name, what it means, and chips for the gateway's keys and whether it's live yet. */
  const card = ({ choice, selected, disabled, text, chip }: { choice: Choice; selected: boolean; disabled: boolean; text: string; chip?: { label: string; tone: "muted" | "live" | "test" } }, modes: Modes) => {
    const key = choice.mode === "whatsapp" ? "whatsapp" : choice.gateway;
    const waiting = selected && modes.chosen !== modes.live;
    const Icon = choice.mode === "whatsapp" ? MessageCircle : CreditCard;
    return (
      <li key={key}>
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          disabled={disabled || selected || saving}
          onClick={() => setAsking(choice)}
          className={cn(
            "w-full rounded-2xl border p-4 text-left transition-colors",
            selected ? "border-primary bg-primary/[0.04]" : "border-border",
            !disabled && !selected ? "hover:border-accent-ink/50" : "",
            disabled && "opacity-70",
          )}
        >
          <span className="flex flex-wrap items-center gap-2">
            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", selected ? "border-primary bg-primary text-on-primary" : "border-border")} aria-hidden>
              {selected ? <Check className="size-3" /> : null}
            </span>
            <Icon className={cn("size-4 shrink-0", choice.mode === "whatsapp" ? "text-brand-whatsapp" : "text-accent-ink")} aria-hidden />
            <span className="font-semibold text-fg">{choiceName(choice)}</span>
            {selected ? (
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", waiting ? "bg-accent/15 text-accent-ink" : "bg-primary text-on-primary")}>
                {waiting ? t.afterPublish : t.inUse}
              </span>
            ) : null}
            {chip ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  chip.tone === "muted" ? "bg-subtle text-muted" : chip.tone === "live" ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200" : "bg-brand-gold/20 text-accent-ink",
                )}
              >
                {chip.label}
              </span>
            ) : null}
          </span>
          <span className="mt-2 block text-sm text-muted">{text}</span>
        </button>
      </li>
    );
  };

  const gatewayCard = (gateway: PaymentGatewayInfo, data: PaymentGatewaysResponse, modes: Modes) =>
    card(
      {
        choice: { mode: "online", gateway: gateway.id },
        selected: modes.chosen === "online" && gateway.id === data.current,
        disabled: !gateway.configured,
        text: gateway.canHold ? t.holds : t.charges,
        chip: !gateway.configured ? { label: t.noKeys, tone: "muted" } : gateway.live ? { label: t.live, tone: "live" } : { label: t.test, tone: "test" },
      },
      modes,
    );

  const question = (choice: Choice, modes: Modes) =>
    choice.mode === "whatsapp"
      ? t.confirmWhatsapp
      : modes.chosen === "whatsapp"
        ? fillTemplate(t.confirmOnline, { gateway: gatewayName(choice.gateway) })
        : fillTemplate(t.confirm, { gateway: gatewayName(choice.gateway) });

  return (
    <section className="rounded-3xl border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <Send className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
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
            {card({ choice: { mode: "whatsapp" }, selected: load.modes.chosen === "whatsapp", disabled: false, text: t.whatsappText }, load.modes)}
            {load.data.gateways.map((gateway) => gatewayCard(gateway, load.data, load.modes))}
          </ul>
          <AnimatePresence>
            {asking ? (
              <m.div role="alertdialog" aria-label={question(asking, load.modes)} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-accent/10 p-3 pl-4">
                <p className="text-sm text-fg">{question(asking, load.modes)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="ghost" className="h-9 px-3" onClick={() => setAsking(null)}>
                    {t.keep}
                  </Button>
                  <Button className="h-9 px-4" disabled={saving} onClick={() => void choose(asking, load.data, load.modes)}>
                    {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {fillTemplate(t.yes, { choice: choiceName(asking) })}
                  </Button>
                </div>
              </m.div>
            ) : null}
          </AnimatePresence>
          {load.modes.chosen !== load.modes.live ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-dashed border-accent-ink/40 p-3 pl-4">
              <p className="min-w-0 flex-1 text-sm text-fg">{load.modes.chosen === "whatsapp" ? t.pendingWhatsapp : t.pendingOnline}</p>
              <Button className="h-9 px-4" onClick={() => setSheetOpen(true)}>
                {content.publish.short}
              </Button>
            </div>
          ) : null}
          <p className="mt-3 text-xs text-muted">{t.existing}</p>
          {load.data.changedAt ? (
            <p className="mt-1 text-xs text-muted">{fillTemplate(t.changed, { who: load.data.changedBy ?? t.someone, time: formatDateTime(load.data.changedAt, "en", "Asia/Kolkata") })}</p>
          ) : null}
        </>
      )}
    </section>
  );
}
