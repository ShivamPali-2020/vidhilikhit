"use client";

import { Bell, BellOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getPublicEnv } from "@/config/env";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/app/push";
import { cn } from "@/lib/utils/cn";
import type { AppLabels, Locale } from "@/types";
import { buttonClasses } from "../Button";

type PushToggleProps = {
  labels: AppLabels["notifications"];
  /** The signed-in visitor's access token (the device is saved for their account). */
  token: string;
  /** The language the notifications come in (a client's; the team's are English). */
  locale: Locale;
  className?: string;
};

/**
 * "Notifications on this device": turns the app's notifications on or off
 * for the signed-in account on this phone or computer (docs/app/SKILL.md).
 * Says why when it can't: blocked in the browser, an iPhone that needs the
 * app installed first, or a browser without notifications. Hidden while it
 * works out where it stands, and when notifications aren't set up at all.
 */
export function PushToggle({ labels, token, locale, className }: PushToggleProps) {
  const [state, setState] = useState<PushState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    pushState().then(
      (next) => active && setState(next),
      () => active && setState("unsupported"),
    );
    return () => {
      active = false;
    };
  }, []);

  // Notifications aren't set up for this site (no key): nothing to offer.
  if (state === "loading" || !getPublicEnv().vapidPublicKey) return null;

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setState(state === "on" ? await turnOffPush(token) : await turnOnPush(token, locale));
    } catch (error) {
      console.error("notifications not changed", error);
      setFailed(true);
    }
    setBusy(false);
  };

  const note =
    state === "denied" ? labels.denied : state === "needs-install" ? labels.needsInstall : state === "unsupported" ? labels.unsupported : state === "on" ? labels.isOn : null;
  const canToggle = state === "on" || state === "off";

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex min-w-0 gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full",
            state === "on" ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300" : "bg-accent/15 text-accent-ink",
          )}
        >
          {state === "on" ? <Bell className="size-5" aria-hidden /> : <BellOff className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-fg">{labels.title}</p>
          <p className="text-sm text-muted">{labels.text}</p>
          {note ? <p className={cn("mt-1 text-sm", state === "on" ? "text-emerald-700 dark:text-emerald-300" : "text-fg")}>{note}</p> : null}
          {failed ? (
            <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">
              {labels.failed}
            </p>
          ) : null}
        </div>
      </div>
      {canToggle ? (
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          aria-pressed={state === "on"}
          // Lined up under the words, past the bell.
          className={cn(buttonClasses({ variant: state === "on" ? "secondary" : "primary" }), "ml-[3.25rem] self-start")}
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {busy ? labels.working : state === "on" ? labels.off : labels.on}
        </button>
      ) : null}
    </div>
  );
}
