"use client";

import { Check, Pencil, Target } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { paceView } from "@/lib/insights/pulse";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Pace, RowsList } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { How } from "../charts";

/** The bar's parts on indigo: received in gold, payment links waiting lighter, expected as a faint stripe. */
const PART_TONES = {
  received: "bg-brand-gold",
  waiting: "bg-brand-gold/55",
  expected: "bg-[repeating-linear-gradient(135deg,rgb(246_172_11/0.35)_0_6px,rgb(246_172_11/0.15)_6px_12px)]",
} as const;

/**
 * On pace for (owners, this month), inside the Pulse band: money received so
 * far, payment links waiting and the usual for the days left, as one bar
 * against the optional monthly goal (a line on the bar; the bar turns gold
 * when it's reached). "Set a goal" edits it in place.
 */
export function PaceBar({ pace, money, onOpen, onGoal }: { pace: Pace; money: (paise: number) => string; onOpen: (list: RowsList) => void; onGoal: (paise: number | null) => Promise<void> }) {
  const { content } = useDashboard();
  const w = content.insights.command.pace;
  const view = paceView(pace);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);

  const open = () => {
    setDraft(pace.goal ? String(Math.round(pace.goal / 100)) : "");
    setFailed(false);
    setEditing(true);
  };
  const save = async (paise: number | null) => {
    setSaving(true);
    setFailed(false);
    try {
      await onGoal(paise);
      setEditing(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const rupees = Number(draft.replace(/[^\d]/g, ""));
    if (rupees > 0) void save(rupees * 100);
  };

  const status =
    view.status === "reached"
      ? w.reached
      : view.status === "onTrack"
        ? fillTemplate(w.onTrack, { goal: money(pace.goal ?? 0), days: pace.daysLeft })
        : view.status === "short"
          ? fillTemplate(w.short, { short: money(view.short), days: pace.daysLeft })
          : fillTemplate(w.noGoal, { days: pace.daysLeft });

  return (
    <div className="mt-5 rounded-3xl bg-white/[0.05] p-4 ring-1 ring-white/10 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="flex items-baseline gap-2">
          <span className="text-sm font-medium text-brand-lavender">{w.title}</span>
          <span className="font-display text-2xl font-semibold tracking-tight text-brand-gold sm:text-3xl">{money(pace.total)}</span>
        </p>
        {editing ? null : (
          <button
            type="button"
            onClick={open}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-brand-ivory ring-1 ring-white/20 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
          >
            {pace.goal ? <Pencil className="size-3.5" aria-hidden /> : <Target className="size-3.5" aria-hidden />}
            {pace.goal ? `${fillTemplate(w.goal, { goal: money(pace.goal) })} · ${w.editGoal}` : w.setGoal}
          </button>
        )}
      </div>

      <div className="relative mt-4">
        <div className={cn("flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-white/10", view.status === "reached" && "ring-2 ring-brand-gold/70")}>
          {view.parts.map((part) =>
            part.width > 0 ? (
              <button
                key={part.key}
                type="button"
                title={`${w[part.key]}: ${money(part.value)}`}
                aria-label={`${w[part.key]}: ${money(part.value)}`}
                onClick={part.key === "received" ? () => onOpen("money") : part.key === "waiting" ? () => onOpen("links") : undefined}
                disabled={part.key === "expected"}
                className={cn("h-full transition-[filter] first:rounded-l-full last:rounded-r-full enabled:hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory", PART_TONES[part.key])}
                style={{ width: `${part.width}%` }}
              />
            ) : null,
          )}
        </div>
        {view.goalAt !== null ? (
          <span aria-hidden className="absolute -bottom-1.5 -top-1.5 w-0.5 -translate-x-1/2 rounded-full bg-brand-ivory" style={{ left: `${Math.min(view.goalAt, 99.6)}%` }} />
        ) : null}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand-lavender">
        {view.parts.map((part) => (
          <li key={part.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2.5 rounded-sm", PART_TONES[part.key])} />
            {w[part.key]}
            <span className="font-semibold tabular-nums text-brand-ivory">{money(part.value)}</span>
          </li>
        ))}
      </ul>

      <p className={cn("mt-3 inline-flex items-center gap-1.5 text-sm font-medium", view.status === "reached" ? "text-brand-gold" : "text-brand-ivory")}>
        {view.status === "reached" ? <Check className="size-4" aria-hidden /> : null}
        {status}
      </p>
      {pace.expected === null ? <p className="mt-1 text-xs text-brand-lavender/80">{w.noExpected}</p> : null}

      {editing ? (
        <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-brand-lavender">
            {w.goalLabel}
            <input
              inputMode="numeric"
              ref={field}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="h-10 w-40 rounded-xl border border-white/20 bg-white/10 px-3 text-base text-brand-ivory placeholder:text-brand-lavender/60 focus:border-brand-gold focus:outline-none focus:ring-2 focus:ring-brand-gold/40 sm:text-sm"
              placeholder="60000"
            />
          </label>
          <button type="submit" disabled={saving} className="h-10 rounded-full bg-brand-gold px-4 text-sm font-semibold text-brand-indigo transition hover:brightness-105 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory">
            {w.save}
          </button>
          {pace.goal ? (
            <button type="button" disabled={saving} onClick={() => void save(null)} className="h-10 rounded-full px-3 text-sm font-medium text-brand-ivory ring-1 ring-white/20 hover:bg-white/10 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold">
              {w.clear}
            </button>
          ) : null}
          <button type="button" onClick={() => setEditing(false)} className="h-10 rounded-full px-3 text-sm font-medium text-brand-lavender hover:text-brand-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold">
            {w.cancel}
          </button>
          {failed ? (
            <p role="alert" className="w-full text-xs text-rose-200">
              {w.failed}
            </p>
          ) : null}
        </form>
      ) : null}
      <How text={w.how} className="mt-3 text-brand-lavender/80 [&_p]:bg-white/10 [&_p]:text-brand-ivory [&_summary:hover]:text-brand-ivory" />
    </div>
  );
}
