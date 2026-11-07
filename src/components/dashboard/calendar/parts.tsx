"use client";

import { X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { CalendarBooking } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { IST } from "../parts";

export type CalendarLabels = DashboardContent["calendarPage"];

/** "10:00 am". */
export const timeLabel = (instant: string | number) => formatTime(new Date(instant), "en", IST);

/** "10 am" for whole hours, "10:30 am" otherwise. */
export const shortTime = (instant: string | number) => timeLabel(instant).replace(":00", "");

/** "10:00 am – 10:25 am". */
export const rangeLabel = (start: string | number, end: string | number) => `${timeLabel(start)} – ${timeLabel(end)}`;

/** How a booking looks on the calendar, by where it stands. */
export type Tone = "session" | "request" | "link" | "past" | "closed";

export const toneOf = (booking: CalendarBooking, now: number): Tone => {
  if (booking.status === "awaiting_approval") return "request";
  if (booking.status === "held") return "link";
  if (booking.status === "confirmed") return Date.parse(booking.endsAt) < now ? "past" : "session";
  if (booking.status === "completed" || booking.status === "no_show") return "past";
  return "closed";
};

/** Each tone's card: sessions solid indigo, requests gold, payment links dashed, the past faded, cancelled struck through. */
export const TONE_CLASS: Record<Tone, string> = {
  session: "border-primary bg-primary text-on-primary shadow-[0_8px_20px_-12px_rgb(var(--c-primary)/0.9)]",
  request: "border-accent bg-accent/[0.18] text-fg",
  link: "border-dashed border-primary/60 bg-surface text-fg",
  past: "border-border bg-subtle text-muted",
  closed: "border-border bg-bg text-muted line-through decoration-muted/60",
};

/** A dot in a tone's colour (month view, schedule). */
export const TONE_DOT: Record<Tone, string> = {
  session: "bg-primary",
  request: "bg-accent",
  link: "bg-primary/40",
  past: "bg-muted/50",
  closed: "bg-border",
};

/**
 * A bottom sheet on phones, a centred card on computers (the native dialog:
 * Esc and the backdrop close it). Open while mounted.
 */
export function CalendarSheet({
  title,
  icon: Icon,
  iconClass,
  subtitle,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  icon: LucideIcon;
  iconClass?: string;
  subtitle?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={onBackdrop}
      aria-label={title}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-none w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-brand-indigo/45 backdrop:backdrop-blur-[3px] sm:inset-0 sm:m-auto sm:h-fit sm:max-w-md"
    >
      <div className="max-h-[88dvh] overflow-y-auto overflow-x-hidden rounded-t-[1.75rem] border-t border-border bg-bg px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-30px_80px_-40px_rgb(var(--c-primary)/0.6)] motion-safe:animate-sheet-up sm:rounded-[1.75rem] sm:border sm:p-6 sm:motion-safe:animate-rise">
        <span aria-hidden className="mx-auto block h-1.5 w-10 rounded-full bg-border sm:hidden" />
        <div className="mt-3 flex items-start gap-3 sm:mt-0">
          <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold", iconClass)}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold text-fg [overflow-wrap:anywhere]">{title}</h2>
            {subtitle ? <div className="mt-1 text-sm text-muted">{subtitle}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
