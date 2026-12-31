"use client";

import { CalendarClock, Check, Clock, Loader2, MessageCircle, RotateCw, Ticket, UserRound, XCircle } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/common/Button";
import { siteConfig } from "@/config/site.config";
import { ApiError, api } from "@/lib/api/client";
import { whatsappHref } from "@/lib/booking";
import { openCheckout } from "@/lib/payments/checkout";
import { fillTemplate, formatLongDate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import { istDate } from "@/lib/subscriptions/plans";
import type { CreditLinkResponse, Locale, UiDictionary } from "@/types";

const IST = "Asia/Kolkata";
type Load = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; link: CreditLinkResponse };

/**
 * A payment link for credits (`/plans/pay/?id=…`, docs/subscriptions/SKILL.md
 * → Credit packs → Payment link): what Siddhesh set aside, from when until
 * when, what to pay and by when, and Pay (the gateway's window, then the
 * backend's check). Paid: the credits are on the email, to book from the
 * account. Expired or withdrawn: say so, with WhatsApp. Read in the browser
 * (the id is in the address); the first read asks the gateway too, for a
 * client back from a gateway's own page.
 */
export function CreditLinkPay({ labels, serviceNames, locale }: { labels: UiDictionary["plans"]; serviceNames: Record<string, string>; locale: Locale }) {
  const t = labels.payLink;
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [stage, setStage] = useState<"idle" | "opening" | "checking">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  /** The payment window was opened on this page before: the backend checks the order still takes payments. */
  const windowOpened = useRef(false);

  const readAddress = useEffectEvent(() => setId(new URLSearchParams(window.location.search).get("id")));
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    api.creditLink(id, attempt === 0).then(
      (link) => active && setLoad({ status: "ready", link }),
      (error: unknown) => active && setLoad({ status: error instanceof ApiError && error.status === 404 ? "missing" : "error" }),
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  /** After paying (or closing the window while a UPI payment may still be on its way): ask a few times, the gateway too. */
  const settle = async (linkId: string) => {
    for (let tries = 0; tries < 6; tries += 1) {
      const link = await api.creditLink(linkId, true).catch(() => null);
      if (link && link.state !== "waiting") {
        setLoad({ status: "ready", link });
        return link.state;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    return "waiting";
  };

  const pay = async () => {
    if (!id || stage !== "idle") return;
    setStage("opening");
    setProblem(null);
    try {
      const opened = await api.creditLinkCheckout(id, windowOpened.current);
      windowOpened.current = true;
      const outcome = await openCheckout({
        session: opened.checkout,
        amountPaise: opened.amountPaise,
        name: siteConfig.name,
        description: t.eyebrow,
        prefill: { name: opened.contact.name, email: opened.contact.email, contact: opened.contact.phone },
        timeoutSeconds: Math.max(60, (Date.parse(opened.payBy) - Date.now()) / 1000),
        report: { orderId: id },
      });
      if (outcome.kind === "dismissed" && outcome.failure === null) {
        setStage("idle");
        return;
      }
      setStage("checking");
      if (outcome.kind === "paid") await api.verifyPlanPayment({ orderId: id, result: outcome.result }).catch(() => undefined);
      const state = await settle(id);
      if (state !== "paid") setProblem(t.failed);
    } catch (error) {
      setProblem(error instanceof ApiError && error.code === "payment_in_progress" ? t.inProgress : error instanceof ApiError && error.message ? error.message : t.error);
      if (error instanceof ApiError && error.code === "not_payable") setAttempt((count) => count + 1);
    }
    setStage("idle");
  };

  const shell = (children: React.ReactNode) => <div className="space-y-5">{children}</div>;
  const whatsapp = (email: string) => (
    <ButtonLink href={whatsappHref(fillTemplate(t.whatsappMessage, { email }))} locale={locale} target="_blank" rel="noopener noreferrer" variant="secondary">
      <MessageCircle className="size-4" aria-hidden />
      {t.whatsapp}
    </ButtonLink>
  );

  if (id === null || load.status === "missing") {
    return shell(
      <div className="rounded-[2rem] border border-border bg-surface p-8 text-center">
        <p className="font-display text-xl font-semibold text-fg">{t.missingTitle}</p>
        <p className="mx-auto mt-2 max-w-md text-pretty text-muted">{t.missingText}</p>
        <div className="mt-5">{whatsapp("")}</div>
      </div>,
    );
  }
  if (load.status === "loading") {
    return (
      <p role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
        <Loader2 className="size-5 animate-spin text-accent-ink" aria-hidden />
        {t.loading}
      </p>
    );
  }
  if (load.status === "error") {
    return shell(
      <div role="alert" className="rounded-[2rem] border border-border bg-surface p-8 text-center">
        <p className="text-fg">{t.error}</p>
        <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)} className="mt-5">
          <RotateCw className="size-4" aria-hidden />
          {t.retry}
        </Button>
      </div>,
    );
  }

  const { link } = load;
  const amount = formatPaise(link.amountPaise, locale);
  const start = formatLongDate(istDate(Date.parse(link.startsAt)), locale);
  const end = formatLongDate(istDate(Date.parse(link.endsAt) - 1), locale);
  const deadline = formatWeekdayDateTime(link.payBy, locale, IST);
  const name = link.contactName.trim().split(/\s+/)[0] || link.email;
  const open = link.state === "waiting" || link.state === "failed";
  const ended = link.state === "expired" || link.state === "cancelled";
  const Icon = link.state === "paid" ? Check : ended ? XCircle : Ticket;

  return shell(
    <>
      <div role="status" aria-live="polite" className="relative isolate overflow-hidden rounded-[2rem] bg-brand-indigo px-6 py-8 text-center text-brand-ivory md:px-10 md:py-10">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(var(--c-accent)/0.35),transparent_70%)]" />
        <p className="text-xs font-semibold text-brand-gold [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.18em]">{t.eyebrow}</p>
        <span
          aria-hidden
          className={
            link.state === "paid"
              ? "mx-auto mt-4 grid size-16 place-items-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-300/40"
              : ended
                ? "mx-auto mt-4 grid size-16 place-items-center rounded-full bg-brand-ivory/10 text-brand-lavender ring-1 ring-brand-ivory/20"
                : "mx-auto mt-4 grid size-16 place-items-center rounded-full bg-brand-gold/15 text-brand-gold ring-1 ring-brand-gold/40"
          }
        >
          <Icon className="size-8" />
        </span>
        <h1 className="mt-4 font-display text-3xl font-semibold md:text-4xl">
          {link.state === "paid" ? t.paidTitle : link.state === "expired" ? t.expiredTitle : link.state === "cancelled" ? t.cancelledTitle : fillTemplate(t.title, { name })}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-brand-lavender">
          {link.state === "paid"
            ? fillTemplate(t.paidText, { email: link.email })
            : link.state === "expired"
              ? fillTemplate(t.expiredText, { deadline })
              : link.state === "cancelled"
                ? t.cancelledText
                : fillTemplate(t.intro, { start, end })}
        </p>
        {link.label ? (
          <p className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand-gold to-accent px-3 py-1 text-sm font-semibold text-brand-indigo">
            <Ticket className="size-4" aria-hidden />
            {link.label}
          </p>
        ) : null}
      </div>

      <div className="rounded-[2rem] border border-border bg-surface p-6 md:p-8">
        <p className="text-xs font-semibold text-accent-ink [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.14em]">{t.includes}</p>
        <ul className="mt-3 space-y-2">
          {link.lines.map((line, at) => {
            const services = line.services.map((slug) => serviceNames[slug] ?? slug);
            return (
              <li key={at} className="flex items-start gap-2.5 text-fg">
                <Check className="mt-1 size-4 shrink-0 text-accent-ink" aria-hidden />
                <span>{services.length > 1 ? fillTemplate(labels.pool, { count: line.credits, services: services.join(", ") }) : fillTemplate(labels.line, { count: line.credits, service: services[0] ?? "" })}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <CalendarClock className="size-4 shrink-0" aria-hidden />
          {start} – {end}
        </p>

        {open ? (
          <div className="mt-6 border-t border-border pt-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-muted">{t.toPay}</p>
                <p className="font-display text-4xl font-semibold tabular-nums text-fg">{amount}</p>
              </div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-fg">
                <Clock className="size-4 text-accent-ink" aria-hidden />
                {fillTemplate(t.payBy, { deadline })}
              </p>
            </div>
            {problem || link.state === "failed" ? (
              <p role="alert" className="mt-4 rounded-xl bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">
                {problem ?? t.failed}
              </p>
            ) : null}
            <Button onClick={() => void pay()} disabled={stage !== "idle"} size="lg" className="mt-5 w-full">
              {stage !== "idle" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Ticket className="size-4" aria-hidden />}
              {stage === "opening" ? t.opening : stage === "checking" ? t.checking : fillTemplate(t.pay, { amount })}
            </Button>
            <p className="mt-3 text-center text-xs text-muted">{fillTemplate(t.after, { email: link.email })}</p>
          </div>
        ) : null}

        {link.state === "paid" ? (
          <div className="mt-6 border-t border-border pt-6 text-center">
            <ButtonLink href="/account/#plans" locale={locale}>
              <UserRound className="size-4" aria-hidden />
              {t.account}
            </ButtonLink>
          </div>
        ) : null}
        {ended ? <div className="mt-6 border-t border-border pt-6 text-center">{whatsapp(link.email)}</div> : null}
      </div>
    </>,
  );
}
