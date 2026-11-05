"use client";

import { Loader2, Mail, MailX } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClasses } from "@/components/common/Button";
import { loadMarketing, saveMarketing } from "@/lib/account/account-data";
import { cn } from "@/lib/utils/cn";
import type { AccountContent } from "./account.schema";

type MarketingToggleProps = {
  labels: AccountContent["account"]["marketing"];
  className?: string;
};

/**
 * "Offers and festival greetings": the signed-in client says yes or no to
 * marketing emails for their proven email (never on until they say so).
 * Booking emails don't depend on it. Hidden until it knows where they stand.
 */
export function MarketingToggle({ labels, className }: MarketingToggleProps) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadMarketing().then(
      (subscribed) => active && setOn(subscribed),
      () => active && setOn(false),
    );
    return () => {
      active = false;
    };
  }, []);

  if (on === null) return null;

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setOn(await saveMarketing(!on));
    } catch (error) {
      console.error("marketing emails not changed", error);
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex min-w-0 gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", on ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300" : "bg-accent/15 text-accent-ink")}>
          {on ? <Mail className="size-5" aria-hidden /> : <MailX className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-fg">{labels.title}</p>
          <p className="text-sm text-muted">{labels.text}</p>
          {on ? <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">{labels.isOn}</p> : null}
          {failed ? (
            <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">
              {labels.failed}
            </p>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={on}
        // Lined up under the words, past the icon.
        className={cn(buttonClasses({ variant: on ? "secondary" : "primary" }), "ml-[3.25rem] self-start")}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {busy ? labels.working : on ? labels.off : labels.on}
      </button>
    </div>
  );
}
