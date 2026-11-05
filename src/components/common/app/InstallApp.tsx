"use client";

import { Download, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { COMPUTER_GUIDES, getInstallState, installHelp, promptInstall, subscribeInstall, type InstallHelp, type InstallState } from "@/lib/app/install";
import { cn } from "@/lib/utils/cn";
import type { AppLabels } from "@/types";
import { buttonClasses } from "../Button";

type InstallAppProps = {
  labels: AppLabels;
  /** `button`: a secondary pill. `row`: a full-width row (the menu sheet, the dashboard's sidebar). */
  look?: "button" | "row";
  /**
   * Show the button in the page's HTML, before the script knows the browser,
   * where its place is kept anyway (the hero's app strip); otherwise it
   * appears once the script runs.
   */
  beforeLoad?: boolean;
  className?: string;
};

/** The steps for this browser; Chrome and Edge on a computer end with where the app lands on that system. */
const stepsFor = ({ guide, os }: InstallHelp, labels: AppLabels): string[] => {
  const steps = labels.guides[guide];
  if ((guide === "chrome" || guide === "edge") && (os === "windows" || os === "mac" || os === "linux" || os === "chromeos")) return [...steps, labels.endings[os]];
  return [...steps];
};

/** Before the page's script runs, there's nothing to offer (the server can't know the browser). */
const serverState = (): InstallState => "installed";
const serverStateShown = (): InstallState => "steps";

/**
 * "Get the app": opens the browser's own install window where there is one
 * (Chrome, Edge on Android and computers); elsewhere a sheet with the steps
 * for that phone and browser (iPhone: Share → Add to Home Screen; Samsung
 * Internet, Firefox, Mac Safari: their menus). Hidden once the site runs as
 * the installed app, and wherever the site can't be installed (inside
 * Instagram, Facebook and other apps' browsers; Firefox on a computer).
 */
export function InstallApp({ labels, look = "button", beforeLoad, className }: InstallAppProps) {
  const state = useSyncExternalStore(subscribeInstall, getInstallState, beforeLoad ? serverStateShown : serverState);
  const [help, setHelp] = useState<InstallHelp | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (help && !dialog.open) dialog.showModal();
    if (!help && dialog.open) dialog.close();
  }, [help]);

  if (state === "installed" || state === "unavailable") return null;

  const open = async () => {
    if (state === "prompt") {
      await promptInstall();
      return;
    }
    setHelp(installHelp());
  };

  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) setHelp(null);
  };

  const computer = help !== null && COMPUTER_GUIDES.includes(help.guide);
  const steps = help ? stepsFor(help, labels) : [];

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup={state === "prompt" ? undefined : "dialog"}
        className={cn(
          look === "button"
            ? buttonClasses({ variant: "secondary" })
            : "flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          className,
        )}
      >
        <Download className={cn("size-4", look === "row" && "text-accent-ink")} aria-hidden />
        {labels.get}
      </button>

      <dialog
        ref={dialogRef}
        onClose={() => setHelp(null)}
        onClick={onBackdrop}
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-brand-indigo/45 backdrop:backdrop-blur-[3px] sm:inset-0 sm:m-auto sm:h-fit sm:max-w-md"
      >
        <div className="rounded-t-[1.75rem] border-t border-border bg-bg px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-30px_80px_-40px_rgb(var(--c-primary)/0.6)] motion-safe:animate-sheet-up sm:rounded-[1.75rem] sm:border sm:p-6 sm:motion-safe:animate-rise">
          <span aria-hidden className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-border sm:hidden" />
          <div className="flex items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 56px app icon; images are unoptimised in the static export */}
            <img src="/app/icon-192.png" alt="" width={56} height={56} className="size-14 shrink-0 rounded-2xl shadow-sm" />
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-display text-xl font-semibold text-fg">
                {labels.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{computer ? labels.textComputer : labels.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setHelp(null)}
              aria-label={labels.close}
              className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <ol className="mt-5 space-y-3">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm text-fg">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-semibold text-accent-ink">{index + 1}</span>
                <span className="pt-1">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </dialog>
    </>
  );
}
