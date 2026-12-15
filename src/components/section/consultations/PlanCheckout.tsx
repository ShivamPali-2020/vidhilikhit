"use client";

import { Check, Crown, Loader2, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Button, ButtonLink } from "@/components/common/Button";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { siteConfig } from "@/config/site.config";
import { useSession } from "@/hooks/use-session";
import { loadProfile } from "@/lib/account/account-data";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate, formatPaise } from "@/lib/format";
import { openCheckout } from "@/lib/payments/checkout";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { Locale, PhoneDraft, UiDictionary } from "@/types";
import { journeyFields, track } from "@/lib/insights/tracker";

type CheckoutLabels = UiDictionary["plans"]["checkout"];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Buying a plan online (docs/subscriptions/SKILL.md → Buying a plan online): a
 * dialog over a plan card (online booking mode only). The client confirms their
 * name, email and phone (prefilled from their account when signed in), pays the
 * plan's price through the gateway, and the plan's credits land on that email.
 * A guest need not sign in; they later book by signing in with that email (or
 * the no-login "Have a plan? Book free" dialog). Rendered into `<body>` so the
 * overlay clears the header (the consultations section is `isolate`).
 */
export function PlanCheckout({
  plan,
  labels,
  phoneLabels,
  locale,
  onClose,
}: {
  plan: { id: string; name: string; payPaise: number };
  labels: CheckoutLabels;
  phoneLabels: UiDictionary["phone"];
  locale: Locale;
  onClose: () => void;
}) {
  const ids = { name: useId(), email: useId(), phone: useId() };
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<PhoneDraft>(() => emptyPhone());
  const [stage, setStage] = useState<"form" | "working" | "done">("form");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Signed in: fill the name, email and phone from the account so there's little to type.
  const session = useSession();
  const userId = session.status === "signed-in" ? session.session.user.id : undefined;
  const userEmail = session.status === "signed-in" ? session.session.user.email ?? "" : "";
  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadProfile(userId).then(
      (profile) => {
        if (!active) return;
        setEmail((current) => current || userEmail || profile.email);
        setName((current) => current || profile.fullName);
        if (profile.phone) setPhone((current) => (current.number ? current : phoneDraft(profile.phone)));
      },
      () => active && setEmail((current) => current || userEmail),
    );
    return () => {
      active = false;
    };
  }, [userId, userEmail]);

  const savedPhone = completePhone(phone);
  const ok = name.trim().length > 0 && EMAIL.test(email.trim()) && Boolean(savedPhone);

  // The webhook may make the subscription a moment after paying, so after verifying we look a few times.
  const poll = async (orderId: string): Promise<"paid" | "failed" | "pending"> => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const status = await api.planOrderStatus(orderId).catch(() => null);
      if (status?.state === "paid") return "paid";
      if (status?.state === "failed") return "failed";
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    return "pending";
  };

  const buy = async () => {
    setTried(true);
    if (!ok || !savedPhone || busy) return;
    setBusy(true);
    setError(null);
    setStage("working");
    try {
      const { visitor, visit } = journeyFields();
      const order = await api.planOrder({ planId: plan.id, locale, contact: { name: name.trim(), email: email.trim().toLowerCase(), phone: savedPhone }, ...(visitor && visit ? { visitor, visit } : {}) });
      // Insights: a plan's payment window opened.
      track("plan", plan.id);
      const outcome = await openCheckout({
        session: order.checkout,
        amountPaise: order.amountPaise,
        name: siteConfig.name,
        description: fillTemplate(labels.title, { plan: plan.name }),
        prefill: { name: name.trim(), email: email.trim(), contact: savedPhone },
        timeoutSeconds: 1200,
        report: { orderId: order.orderId },
      });
      if (outcome.kind === "dismissed" && outcome.failure !== null) {
        setStage("form");
        setError(labels.failed);
        return;
      }
      // Paid (or closed, when a UPI payment may still be on its way): verify, then wait for the plan to appear.
      if (outcome.kind === "paid") await api.verifyPlanPayment({ orderId: order.orderId, result: outcome.result }).catch(() => undefined);
      const state = await poll(order.orderId);
      if (state === "paid") {
        track("paid", "plan");
        setStage("done");
      } else {
        setStage("form");
        setError(labels.failed);
      }
    } catch (problem) {
      setStage("form");
      setError(problem instanceof ApiError && problem.message ? problem.message : labels.error);
    } finally {
      setBusy(false);
    }
  };

  const overlay = (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-indigo/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={fillTemplate(labels.title, { plan: plan.name })}>
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-bg shadow-2xl sm:rounded-3xl">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.12),transparent_60%)] px-5 py-4">
          <p className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold text-fg">
            <Crown className="size-5 shrink-0 text-accent-ink" aria-hidden />
            <span className="truncate">{fillTemplate(labels.title, { plan: plan.name })}</span>
          </p>
          <button type="button" onClick={onClose} aria-label={labels.close} className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {stage === "done" ? (
            <div className="py-4 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Check className="size-7" aria-hidden />
              </span>
              <p className="mt-4 font-display text-xl font-semibold text-fg">{fillTemplate(labels.done, { plan: plan.name })}</p>
              <p className="mx-auto mt-2 max-w-sm text-pretty text-sm text-muted">{fillTemplate(labels.doneText, { email: email.trim().toLowerCase() })}</p>
              <ButtonLink href="/account/#plans" locale={locale} className="mt-5">
                <Crown className="size-4" aria-hidden />
                {labels.viewAccount}
              </ButtonLink>
            </div>
          ) : (
            <>
              <p className="text-pretty text-sm text-muted">{labels.intro}</p>
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor={ids.name} className={labelClass}>
                    {labels.name}
                  </label>
                  <input id={ids.name} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} aria-invalid={(tried && !name.trim()) || undefined} className={fieldClass} />
                </div>
                <div>
                  <label htmlFor={ids.email} className={labelClass}>
                    {labels.email}
                  </label>
                  <input id={ids.email} type="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={(tried && !EMAIL.test(email.trim())) || undefined} className={cn(fieldClass, "[overflow-wrap:anywhere]")} />
                  <p className="mt-1.5 text-xs text-muted">{labels.emailHint}</p>
                </div>
                <PhoneField id={ids.phone} value={phone} onChange={setPhone} labels={phoneLabels} locale={locale} showErrors={tried} />
              </div>
            </>
          )}
        </div>

        {stage !== "done" ? (
          <footer className="border-t border-border px-5 py-4">
            {error ? <p role="alert" className="mb-3 rounded-xl bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">{error}</p> : null}
            <Button onClick={() => void buy()} disabled={busy} size="lg" className="w-full">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Crown className="size-4" aria-hidden />}
              {stage === "working" ? labels.verifying : fillTemplate(labels.pay, { amount: formatPaise(plan.payPaise, locale) })}
            </Button>
          </footer>
        ) : null}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
