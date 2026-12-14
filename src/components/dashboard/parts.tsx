import { Layers, Mail, MessageCircle, Phone } from "lucide-react";
import { fillTemplate, formatLongDate, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, BookingStatus, DashboardBooking } from "@/types";
import type { DashboardContent } from "./dashboard.schema";

/** India time: every booking time is shown in it. */
export const IST = "Asia/Kolkata";

/** A booking's amount for a line ("₹2,199", or the free label); null for team members, who see no money. */
export const amountLabel = (booking: Pick<DashboardBooking, "paidBy" | "amountPaise">, freeLabel: string): string | null =>
  booking.paidBy === "free" ? freeLabel : booking.amountPaise === null ? null : formatPaise(booking.amountPaise, "en");

/** Parts of a line joined by " · ", leaving out the missing ones. */
export const dotted = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

/** Status colours: gold while waiting, green when on, rose when it isn't happening, grey when done. */
const TONES: Record<BookingStatus, string> = {
  held: "bg-accent/15 text-accent-ink",
  awaiting_approval: "bg-accent/15 text-accent-ink",
  confirmed: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  completed: "bg-subtle text-muted",
  no_show: "bg-subtle text-muted",
  declined: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
  cancelled: "bg-subtle text-muted",
  refund_pending: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
  refunded: "bg-subtle text-muted",
  expired: "bg-subtle text-muted",
};

/** A booking's status as a small pill. */
export function StatusPill({ status, labels }: { status: BookingStatus; labels: DashboardContent["booking"]["statuses"] }) {
  return <span className={cn("inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[status])}>{labels[status]}</span>;
}

const pillLink =
  "inline-flex h-10 min-w-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Call, WhatsApp and email links for a client (from a booking, or their client summary). */
export function ContactLinks({ booking, labels }: { booking: Pick<DashboardBooking, "contactPhone" | "contactEmail">; labels: DashboardContent["booking"]["contact"] }) {
  const digits = booking.contactPhone.replace(/\D/g, "");
  return (
    <div className="flex flex-wrap gap-2">
      {digits ? (
        <>
          <a href={`tel:${booking.contactPhone}`} className={cn(pillLink, "hover:border-accent-ink/50")}>
            <Phone className="size-4 text-accent-ink" aria-hidden />
            {labels.call}
          </a>
          <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" className={cn(pillLink, "hover:border-brand-whatsapp")}>
            <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
            {labels.whatsapp}
          </a>
        </>
      ) : null}
      <a href={`mailto:${booking.contactEmail}`} className={cn(pillLink, "hover:border-accent-ink/50")} title={booking.contactEmail}>
        <Mail className="size-4 shrink-0 text-accent-ink" aria-hidden />
        <span className="truncate">{labels.email}</span>
      </a>
    </div>
  );
}

/** "Asha Patil · 15 August 1994 · 06:45 · Pusad". */
const birthLine = (birth: BirthDetails) => [birth.name, formatLongDate(birth.date, "en"), birth.time, birth.place.name].filter(Boolean).join(" · ");

type AnswerRow = { section: string | null; label: string; value: string };

/** Answers to Siddhesh's own questions (a combo's form, or a single's extra questions), grouped by section. */
function AnswerGroups({ rows }: { rows: AnswerRow[] }) {
  const groups = rows.reduce<{ section: string | null; rows: AnswerRow[] }[]>((list, row) => {
    const last = list.at(-1);
    if (last && last.section === row.section) last.rows.push(row);
    else list.push({ section: row.section, rows: [row] });
    return list;
  }, []);
  return (
    <>
      {groups.map((group, index) => (
        <div key={`${group.section ?? ""}-${index}`} className={group.section ? "rounded-2xl border border-border p-3" : undefined}>
          {group.section ? <p className="mb-1.5 font-semibold text-fg">{group.section}</p> : null}
          <dl className="space-y-1.5">
            {group.rows.map((row, inner) => (
              <div key={`${row.label}-${inner}`} className="grid grid-cols-[minmax(5.5rem,40%)_minmax(0,1fr)] gap-2">
                <dt className="text-muted">{row.label}</dt>
                <dd className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </>
  );
}

/** What the client shared for the consultation: birth details, partner, property or question, then the answers to extra questions; a combo's answers to its form. */
export function BookingFacts({ booking, labels }: { booking: DashboardBooking; labels: DashboardContent["booking"]["details"] }) {
  // A combo: how many consultations, then its own questions, grouped by section.
  if (booking.combo) {
    return (
      <div className="space-y-3 text-sm">
        <ComboMark label={fillTemplate(labels.combo, { count: booking.combo.consultations })} />
        {booking.combo.answers.length === 0 ? <p className="text-muted">{labels.none}</p> : null}
        <AnswerGroups rows={booking.combo.answers} />
      </div>
    );
  }
  const rows: [string, string][] = [];
  if (booking.birth) rows.push([labels.birth, birthLine(booking.birth)]);
  if (booking.partner) rows.push([labels.partner, birthLine(booking.partner)]);
  if (booking.address) rows.push([labels.property, booking.address]);
  if (booking.question) rows.push([labels.question, booking.question]);
  if (rows.length === 0 && booking.extra.length === 0) return <p className="text-sm text-muted">{labels.none}</p>;
  return (
    <div className="space-y-3 text-sm">
      {rows.length > 0 ? (
        <dl className="space-y-1.5">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
              <dt className="text-muted">{label}</dt>
              <dd className="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {booking.extra.length > 0 ? (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{labels.extra}</p>
          <AnswerGroups rows={booking.extra} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The combo mark the dashboard uses everywhere a combo shows (lists, a
 * booking's page, the calendar, Requests): indigo with gold, a stack icon
 * and its label ("Combo · 3-in-1", `dashboard.json` → `common.comboMark`).
 * `compact` for table rows and calendar blocks.
 */
export function ComboMark({ label, compact = false, className }: { label: string; compact?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-indigo font-semibold text-brand-gold ring-1 ring-brand-gold/40",
        compact ? "px-1.5 py-px text-[10px]" : "px-3 py-1 text-xs",
        className,
      )}
    >
      <Layers className={compact ? "size-2.5" : "size-3.5"} aria-hidden />
      {label}
    </span>
  );
}

/** A result line after an action (green) or a problem (rose). */
export function Notice({ text, error }: { text: string; error: boolean }) {
  return (
    <p
      role={error ? "alert" : "status"}
      className={cn(
        "rounded-2xl px-4 py-3 text-sm",
        error ? "bg-rose-600/10 text-rose-800 dark:text-rose-200" : "bg-emerald-600/10 text-emerald-800 dark:text-emerald-200",
      )}
    >
      {text}
    </p>
  );
}
