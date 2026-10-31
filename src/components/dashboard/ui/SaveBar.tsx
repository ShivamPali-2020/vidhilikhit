"use client";

import { Loader2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import type { DashboardContent } from "../dashboard.schema";

type SaveBarProps = {
  /** Whether there are unsaved changes (the bar shows only then). */
  open: boolean;
  saving: boolean;
  /** Save is greyed out while something needs fixing. */
  canSave: boolean;
  onSave: () => void;
  onDiscard: () => void;
  labels: DashboardContent["common"];
};

/**
 * The bar that slides up while a page has unsaved changes: Discard or Save.
 * It sits above the phone's tab bar, and leaving the page (closing the tab or
 * reloading) asks first.
 */
export function SaveBar({ open, saving, canSave, onSave, onDiscard, labels }: SaveBarProps) {
  useEffect(() => {
    if (!open) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open]);

  return (
    <AnimatePresence>
      {open ? (
        <m.div
          role="region"
          aria-label={labels.unsaved}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24, transition: { duration: 0.2 } }}
          transition={{ duration: 0.35, ease: EASE_OUT_SOFT }}
          className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-50 px-3 lg:bottom-5 lg:left-64"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-[1.75rem] border border-accent-ink/30 bg-surface/95 py-2.5 pl-5 pr-2.5 shadow-[0_24px_60px_-24px_rgb(var(--c-primary)/0.6)] backdrop-blur">
            <span className="relative flex size-2.5 shrink-0" aria-hidden>
              <span className="absolute inline-flex size-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-fg">{labels.unsaved}</span>
              <span className="hidden text-xs text-muted sm:block">{labels.unsavedText}</span>
            </span>
            <Button variant="ghost" className="h-10 px-4" disabled={saving} onClick={onDiscard}>
              {labels.discard}
            </Button>
            <Button className="h-10 px-5" disabled={saving || !canSave} onClick={onSave}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {saving ? labels.saving : labels.save}
            </Button>
          </div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
