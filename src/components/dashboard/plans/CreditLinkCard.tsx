"use client";

import { ArrowLeft, Copy, Hourglass, Loader2, MessageCircle, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { firstNameOf } from "@/lib/account/me";
import { api } from "@/lib/api/client";
import { fillTemplate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import { totalCredits } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { CreditLink } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST, Notice } from "../parts";
import { useToast } from "../ui/Toaster";
import { PlanBadge } from "./PlanBadge";

const pillClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-brand-whatsapp focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const dangerButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-rose-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60";

/**
 * A payment link for credits on a client's Plans panel (owners): the credits,
 * what to pay and by when, the link with Copy and Send on WhatsApp (in the
 * client's language), and Cancel link. Expired or cancelled ones show faded,
 * for 14 days.
 */
export function CreditLinkCard({ link, onChanged }: { link: CreditLink; onChanged: () => void }) {
  const { token, content } = useDashboard();
  const t = content.credits.links;
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  const url = `${window.location.origin}/${link.locale}/plans/pay/?id=${link.id}`;
  const waiting = link.state === "waiting";
  const time = formatWeekdayDateTime(link.payBy, "en", IST);
  const digits = link.contactPhone.replace(/\D/g, "");
  const whatsapp = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(
        fillTemplate(t.message[link.locale], {
          name: firstNameOf(link.contactName),
          amount: formatPaise(link.amountPaise, link.locale),
          link: url,
          deadline: formatWeekdayDateTime(link.payBy, link.locale, IST),
        }),
      )}`
    : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ text: t.copied });
    } catch {
      toast({ text: t.error, tone: "error" });
    }
  };

  const cancel = async () => {
    setBusy(true);
    setProblem(false);
    try {
      await api.cancelCreditLink(link.id, token);
      toast({ text: t.cancelledToast });
      onChanged();
    } catch {
      setProblem(true);
      setBusy(false);
    }
  };

  return (
    <div className={cn("rounded-2xl border p-4", waiting ? "border-accent-ink/30 bg-accent/[0.08]" : "border-border bg-subtle/40 opacity-80")}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", waiting ? "bg-brand-indigo text-brand-gold" : "bg-subtle text-muted")}>
          {waiting ? <Hourglass className="size-4" aria-hidden /> : <XCircle className="size-4" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-fg">{t.title}</span>
            <PlanBadge name={link.plan.name.en ?? content.credits.summary.unnamed} credits faded={!waiting} />
            <span className="text-xs text-muted">{fillTemplate(t.sessions, { count: totalCredits(link.plan.lines) })}</span>
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {link.state === "waiting"
              ? fillTemplate(t.text, { amount: formatPaise(link.amountPaise, "en"), time })
              : link.state === "expired"
                ? fillTemplate(t.expired, { time })
                : t.cancelled}
          </p>
        </div>
      </div>
      {waiting ? (
        <>
          <p className="mt-3 rounded-xl bg-surface px-3 py-2 font-mono text-xs text-fg [overflow-wrap:anywhere]">{url.replace(/^https?:\/\//, "")}</p>
          {cancelling ? (
            <div className="mt-3 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4">
              <p className="text-sm text-fg">{t.cancelText}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={cancel} className={dangerButton}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  {t.cancelConfirm}
                </button>
                <Button variant="ghost" disabled={busy} onClick={() => setCancelling(false)}>
                  <ArrowLeft className="size-4" aria-hidden />
                  {t.keep}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {whatsapp ? (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={pillClass}>
                  <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
                  {t.whatsapp}
                </a>
              ) : null}
              <Button variant="secondary" onClick={copy}>
                <Copy className="size-4" aria-hidden />
                {t.copy}
              </Button>
              <Button variant="ghost" className="text-rose-700 hover:bg-rose-600/10 dark:text-rose-300" onClick={() => setCancelling(true)}>
                {t.cancel}
              </Button>
            </div>
          )}
        </>
      ) : null}
      {problem ? (
        <div className="mt-3">
          <Notice text={t.error} error />
        </div>
      ) : null}
    </div>
  );
}
