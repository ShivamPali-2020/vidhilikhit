"use client";

import { CircleAlert, Loader2, MailCheck, MailX } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, ButtonLink } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import type { Locale, UiDictionary } from "@/types";

type UnsubscribeViewProps = {
  labels: UiDictionary["unsubscribe"];
  locale: Locale;
};

type State = "working" | "done" | "resubscribing" | "again" | "invalid" | "test" | "error";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The marketing emails' unsubscribe link (`/unsubscribe/?t=…&c=…`): opening
 * it unsubscribes at once (the link's secret is the proof), then offers
 * "Subscribe again" for a click by mistake. Booking emails don't change.
 */
export function UnsubscribeView({ labels, locale }: UnsubscribeViewProps) {
  const [state, setState] = useState<State>("working");
  const [link, setLink] = useState<{ token: string; campaign?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const run = useEffectEvent(async () => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("t") ?? "";
    const campaign = params.get("c") ?? "";
    if (token === "test") return setState("test");
    if (!UUID.test(token)) return setState("invalid");
    const found = { token, ...(UUID.test(campaign) ? { campaign } : {}) };
    setLink(found);
    try {
      await api.unsubscribe(found);
      setState("done");
    } catch (error) {
      setState(error instanceof ApiError && error.status === 404 ? "invalid" : "error");
    }
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => void run());
    return () => cancelAnimationFrame(frame);
  }, [attempt]);

  const resubscribe = async () => {
    if (!link) return;
    setState("resubscribing");
    try {
      await api.resubscribe({ token: link.token });
      setState("again");
    } catch {
      setState("error");
    }
  };

  const retry = () => {
    setState("working");
    setAttempt((count) => count + 1);
  };

  const view =
    state === "done" || state === "resubscribing"
      ? { icon: MailX, title: labels.done, text: labels.doneText }
      : state === "again"
        ? { icon: MailCheck, title: labels.againDone, text: labels.againText }
        : state === "invalid"
          ? { icon: CircleAlert, title: labels.invalid, text: labels.invalidText }
          : state === "test"
            ? { icon: MailCheck, title: labels.title, text: labels.test }
            : state === "error"
              ? { icon: CircleAlert, title: labels.title, text: labels.error }
              : null;

  return (
    <div className="rounded-[2rem] border border-border bg-surface p-8 text-center shadow-[0_30px_80px_-50px_rgb(var(--c-primary)/0.6)] sm:p-10">
      {view ? (
        <>
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-accent/15 text-accent-ink">
            <view.icon className="size-6" aria-hidden />
          </span>
          <h1 className="mt-5 font-display text-3xl font-semibold text-fg">{view.title}</h1>
          <p role="status" className="mx-auto mt-3 max-w-md text-muted">
            {view.text}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {state === "done" || state === "resubscribing" ? (
              <Button variant="secondary" onClick={resubscribe} disabled={state === "resubscribing"}>
                {state === "resubscribing" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {state === "resubscribing" ? labels.againWorking : labels.again}
              </Button>
            ) : null}
            {state === "error" ? <Button onClick={retry}>{labels.retry}</Button> : null}
            {state === "invalid" ? (
              <ButtonLink href="/account/" locale={locale}>
                {labels.account}
              </ButtonLink>
            ) : null}
            <ButtonLink href="/" locale={locale} variant="ghost">
              {labels.home}
            </ButtonLink>
          </div>
        </>
      ) : (
        <p role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          {labels.working}
        </p>
      )}
    </div>
  );
}
