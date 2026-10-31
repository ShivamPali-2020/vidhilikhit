import { CalendarClock, Clock, ShieldCheck, Video } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { BookingContent } from "./booking.schema";

type BookingSummaryProps = {
  serviceName: string;
  /** The chosen time, written out; null until one is chosen. */
  when: string | null;
  durationLabel: string;
  price: string;
  labels: BookingContent["summary"];
  className?: string;
};

/** The booking at a glance beside the steps (large screens): consultation, time, length, where, total. */
export function BookingSummary({ serviceName, when, durationLabel, price, labels, className }: BookingSummaryProps) {
  return (
    <aside aria-label={labels.title} className={cn("overflow-hidden rounded-[1.75rem] border border-border bg-surface", className)}>
      <div className="relative bg-brand-indigo px-6 py-5 text-brand-ivory">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_90%_at_100%_0%,rgb(var(--c-accent)/0.35),transparent_70%)]"
        />
        <p className="relative text-xs font-semibold text-brand-gold [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.16em]">{labels.title}</p>
        <p className="relative mt-1 font-display text-xl font-semibold">{serviceName}</p>
      </div>
      <dl className="space-y-4 px-6 py-5 text-sm">
        <div className="flex gap-3">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          <div>
            <dt className="text-muted">{labels.when}</dt>
            <dd className={cn("font-medium", when ? "text-fg" : "text-muted")}>{when ?? labels.pickTime}</dd>
          </div>
        </div>
        <div className="flex gap-3">
          <Clock className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          <div>
            <dt className="text-muted">{labels.length}</dt>
            <dd className="font-medium text-fg">{durationLabel}</dd>
          </div>
        </div>
        <div className="flex gap-3">
          <Video className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          <div>
            <dt className="text-muted">{labels.mode}</dt>
            <dd className="font-medium text-fg">{labels.online}</dd>
          </div>
        </div>
      </dl>
      <div className="flex items-end justify-between gap-4 border-t border-border px-6 py-5">
        <div>
          <p className="text-sm text-muted">{labels.total}</p>
          <p className="font-display text-3xl font-semibold text-fg">{price}</p>
        </div>
        <p className="flex max-w-[11rem] items-start gap-1.5 text-right text-xs text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
          {labels.charged}
        </p>
      </div>
    </aside>
  );
}
