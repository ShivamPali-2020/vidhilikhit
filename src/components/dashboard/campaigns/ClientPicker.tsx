"use client";

import { Loader2, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardContent } from "../dashboard.schema";

type Labels = DashboardContent["campaigns"]["editor"]["picker"];

/** Rows drawn at once; searching finds the rest. */
const SHOWN = 150;

/** A client to pick: their name, and what they said about marketing emails. */
export type Person = { email: string; name: string; answer: "yes" | "no" | "notAsked" };

type ClientPickerProps = {
  people: readonly Person[];
  picked: ReadonlySet<string>;
  onPick: (email: string, on: boolean) => void;
  /** "Choose all shown" and "Clear" (left out when each tick saves at once). */
  onPickMany?: (emails: string[], on: boolean) => void;
  /** Clients who unsubscribed can't be ticked (they can still be unticked). */
  blockSaidNo: boolean;
  /** The email being saved, or "all" while any is: ticks wait. */
  saving?: string | null;
  /** Each client's answer about marketing emails (left out where it doesn't matter, e.g. offers). */
  showAnswers?: boolean;
  labels: Labels;
};

/**
 * Every client with a tick box, searchable by name or email, each marked
 * "Said yes", "Not asked" or "Unsubscribed"; "Chosen" shows just the ticked
 * ones. Used for a campaign's chosen clients and for who's in a tag.
 */
export function ClientPicker({ people, picked, onPick, onPickMany, blockSaidNo, saving = null, showAnswers = true, labels: p }: ClientPickerProps) {
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState(false);
  const search = useDeferredValue(query.trim().toLowerCase());
  const matching = people.filter((person) => (!only || picked.has(person.email)) && (!search || person.name.toLowerCase().includes(search) || person.email.includes(search)));
  const shown = matching.slice(0, SHOWN);
  const choosable = matching.filter((person) => !picked.has(person.email) && !(blockSaidNo && person.answer === "no"));
  const count = people.filter((person) => picked.has(person.email)).length;

  return (
    <div className="rounded-2xl border border-border">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <label className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={p.search}
            aria-label={p.search}
            className="h-10 w-full rounded-full border border-border bg-bg pl-10 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
          />
        </label>
        <div role="radiogroup" aria-label={p.show} className="inline-flex shrink-0 rounded-full bg-subtle p-1">
          {[
            { value: false, label: fillTemplate(p.everyone, { count: people.length }) },
            { value: true, label: fillTemplate(p.chosen, { count }) },
          ].map((choice) => (
            <button
              key={String(choice.value)}
              type="button"
              role="radio"
              aria-checked={only === choice.value}
              onClick={() => setOnly(choice.value)}
              className={cn("h-8 rounded-full px-3 text-xs font-semibold transition-colors", only === choice.value ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>

      {onPickMany && (choosable.length > 0 || count > 0) ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border px-4 py-2">
          {choosable.length > 0 ? (
            <button type="button" onClick={() => onPickMany(choosable.map((person) => person.email), true)} className="text-xs font-semibold text-accent-ink hover:underline">
              {fillTemplate(p.chooseAll, { count: choosable.length })}
            </button>
          ) : null}
          {count > 0 ? (
            <button type="button" onClick={() => onPickMany([...picked], false)} className="text-xs font-semibold text-muted hover:text-fg hover:underline">
              {p.clear}
            </button>
          ) : null}
        </div>
      ) : null}

      {shown.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">{people.length === 0 ? p.none : only && !search ? p.noneChosen : fillTemplate(p.noMatch, { query: query.trim() })}</p>
      ) : (
        <ul className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain">
          {shown.map((person) => {
            const on = picked.has(person.email);
            const blocked = blockSaidNo && person.answer === "no" && !on;
            const name = person.name || person.email;
            return (
              <li key={person.email}>
                <label className={cn("flex items-center gap-3 px-4 py-2.5 transition-colors", blocked ? "cursor-not-allowed" : "cursor-pointer hover:bg-subtle/60")} title={blocked ? p.noHint : undefined}>
                  {saving === person.email ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-accent-ink" aria-hidden />
                  ) : (
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={blocked || saving !== null}
                      onChange={(event) => onPick(person.email, event.target.checked)}
                      aria-label={blocked ? `${name}: ${p.noHint}` : fillTemplate(p.pick, { name })}
                      className="size-5 shrink-0 accent-primary disabled:opacity-30"
                    />
                  )}
                  <span className={cn("min-w-0 flex-1", blocked && "opacity-60")}>
                    <span className="block truncate text-sm font-medium text-fg">{name}</span>
                    {person.name ? <span className="block truncate text-xs text-muted">{person.email}</span> : null}
                  </span>
                  {showAnswers ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        person.answer === "yes" && "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
                        person.answer === "notAsked" && "bg-subtle text-muted",
                        person.answer === "no" && "bg-rose-600/10 text-rose-800 dark:text-rose-200",
                      )}
                    >
                      {p.answers[person.answer]}
                    </span>
                  ) : null}
                </label>
              </li>
            );
          })}
          {matching.length > SHOWN ? <li className="px-4 py-3 text-center text-xs text-muted">{fillTemplate(p.more, { count: matching.length - SHOWN })}</li> : null}
        </ul>
      )}
    </div>
  );
}
