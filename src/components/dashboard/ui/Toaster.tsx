"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";

/** A short message after an action, optionally with one action of its own ("Undo"). */
export type ToastInput = {
  text: string;
  tone?: "success" | "error";
  action?: { label: string; run: () => void };
};

type Toast = ToastInput & { id: number };

const ToastContext = createContext<(toast: ToastInput) => void>(() => undefined);

/** Shows a toast at the bottom of the screen (inside `Toaster`). */
export const useToast = () => use(ToastContext);

/** How long a toast stays: longer when it offers an action, so there's time to press it. */
const lifetime = (toast: ToastInput) => (toast.action ? 7000 : 4500);

/**
 * Toasts for the whole dashboard: at most three, newest last, above the
 * save bar (and the phone's tab bar), so neither covers the other. Each leaves by itself; hovering or focusing it keeps it,
 * so "Undo" can't vanish under the finger.
 */
export function Toaster({ dismissLabel, children }: { dismissLabel: string; children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const schedule = useCallback(
    (toast: Toast) => {
      window.clearTimeout(timers.current.get(toast.id));
      timers.current.set(
        toast.id,
        window.setTimeout(() => dismiss(toast.id), lifetime(toast)),
      );
    },
    [dismiss],
  );

  const show = useCallback(
    (input: ToastInput) => {
      next.current += 1;
      const toast = { ...input, id: next.current };
      setToasts((list) => [...list.slice(-2), toast]);
      schedule(toast);
    },
    [schedule],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(9.25rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-28 lg:left-64"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <m.div
              key={toast.id}
              role={toast.tone === "error" ? "alert" : "status"}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97, transition: { duration: 0.18 } }}
              transition={{ duration: 0.32, ease: EASE_OUT_SOFT }}
              onPointerEnter={() => window.clearTimeout(timers.current.get(toast.id))}
              onPointerLeave={() => schedule(toast)}
              onFocus={() => window.clearTimeout(timers.current.get(toast.id))}
              onBlur={() => schedule(toast)}
              className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-fg py-2.5 pl-4 pr-2 text-sm text-bg shadow-[0_18px_50px_-18px_rgb(var(--c-primary)/0.7)]"
            >
              {toast.tone === "error" ? (
                <CircleAlert className="size-5 shrink-0 text-rose-300 dark:text-rose-700" aria-hidden />
              ) : (
                <CircleCheck className="size-5 shrink-0 text-emerald-300 dark:text-emerald-700" aria-hidden />
              )}
              <span className="min-w-0 flex-1 py-1">{toast.text}</span>
              {toast.action ? (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.run();
                    dismiss(toast.id);
                  }}
                  className="shrink-0 rounded-full px-3 py-1.5 font-semibold underline-offset-4 transition-colors hover:bg-bg/10 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {toast.action.label}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label={dismissLabel}
                className="grid size-8 shrink-0 place-items-center rounded-full text-bg/70 transition-colors hover:bg-bg/10 hover:text-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="size-4" aria-hidden />
              </button>
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}
