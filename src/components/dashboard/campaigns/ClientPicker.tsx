"use client";

import { Loader2, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useDebounced } from "@/hooks/use-debounced";
import { loadPeople, loadPeopleEmails } from "@/lib/dashboard/clients-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { PickablePerson } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { LoadMore } from "../ui/LoadMore";

type Labels = DashboardContent["campaigns"]["editor"]["picker"];

type ClientPickerProps = {
  /** Ticks held by the page (a campaign's or an offer's chosen clients); left out for a tag. */
  picked?: ReadonlySet<string>;
  /** A tag whose members are ticked, read from the database; each tick saves at once (`onPick` resolves to false when it didn't). */
  tag?: string | null;
  onPick: (email: string, on: boolean) => unknown;
  /** "Tick all matching" and "Untick all" (left out when each tick saves at once). */
  onPickMany?: (emails: string[], on: boolean) => void;
  /** Clients who unsubscribed can't be ticked (they can still be unticked). */
  blockSaidNo: boolean;
  /** The email being saved, or "all" while any is: ticks wait. */
  saving?: string | null;
  /** Each client's answer about marketing emails (left out where it doesn't matter, e.g. offers). */
  showAnswers?: boolean;
  labels: Labels;
};

type Page = { key: string; rows: PickablePerson[]; total: number; everyone: number; tagSize: number };

/**
 * Everyone who could be picked (booked, said yes or no, or has a tag), with a
 * tick box, searched by name or email and read 50 at a time from the
 * database (`dashboard_people()`), so it works with any number of clients.
 * Each is marked "Said yes", "Not asked" or "Unsubscribed"; "Ticked" shows
 * just the ticked ones. Used for a campaign's and an offer's chosen clients,
 * and for who's in a tag.
 */
export function ClientPicker({ picked, tag = null, onPick, onPickMany, blockSaidNo, saving = null, showAnswers = true, labels: p }: ClientPickerProps) {
  const { content } = useDashboard();
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState(false);
  const [page, setPage] = useState<Page | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [choosingAll, setChoosingAll] = useState(false);
  /** A tag's ticks changed here (saved), over what the database said when the page loaded. */
  const [changed, setChanged] = useState<Map<string, { was: boolean; now: boolean }>>(new Map());
  const search = useDebounced(query.trim());
  const pickedList = picked ? [...picked].sort() : [];
  const onlyList = only && !tag ? pickedList : null;
  /** The ticked emails, as one value, while "Ticked" shows just them. */
  const onlyKey = onlyList?.join(",") ?? null;
  const key = `${search}|${only}|${tag ?? ""}|${onlyKey ?? ""}`;

  useEffect(() => {
    let active = true;
    loadPeople({ query: search, only: onlyKey === null ? null : onlyKey.split(",").filter(Boolean), tag, inTagOnly: only && tag !== null }).then(
      (result) => {
        if (!active) return;
        setPage({ key, ...result });
        setChanged(new Map());
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [key, search, only, tag, onlyKey]);

  const current = page?.key === key ? page : null;
  const isPicked = (person: PickablePerson) => (tag ? (changed.get(person.email)?.now ?? person.inTag) : (picked?.has(person.email) ?? false));
  const tagDelta = [...changed.values()].reduce((sum, item) => sum + Number(item.now) - Number(item.was), 0);
  const count = tag ? (page?.tagSize ?? 0) + tagDelta : (picked?.size ?? 0);

  const pick = async (person: PickablePerson, on: boolean) => {
    const result = await onPick(person.email, on);
    if (tag && result !== false) {
      setChanged((map) => new Map(map).set(person.email, { was: map.get(person.email)?.was ?? person.inTag, now: on }));
    }
  };

  const more = async () => {
    if (!current) return;
    setLoadingMore(true);
    try {
      const next = await loadPeople({ query: search, only: onlyList, tag, inTagOnly: only && tag !== null }, current.rows.length);
      setPage((latest) => (latest?.key === key ? { ...latest, rows: [...latest.rows, ...next.rows] } : latest));
    } finally {
      setLoadingMore(false);
    }
  };

  /** Ticks everyone matching the search (up to 5,000; never those who unsubscribed when that's blocked). */
  const tickAll = async () => {
    if (!onPickMany) return;
    setChoosingAll(true);
    try {
      const emails = await loadPeopleEmails(search, blockSaidNo);
      onPickMany(
        emails.filter((email) => !picked?.has(email)),
        true,
      );
    } finally {
      setChoosingAll(false);
    }
  };

  const rows = current?.rows ?? [];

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
            { value: false, label: fillTemplate(p.everyone, { count: (page?.everyone ?? 0).toLocaleString("en-IN") }) },
            { value: true, label: fillTemplate(p.chosen, { count: count.toLocaleString("en-IN") }) },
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

      {onPickMany && (current?.total || count > 0) ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border px-4 py-2">
          {!only && current && current.total > 0 ? (
            <button type="button" onClick={() => void tickAll()} disabled={choosingAll} className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink hover:underline disabled:opacity-60">
              {choosingAll ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {p.chooseAll}
            </button>
          ) : null}
          {count > 0 ? (
            <button type="button" onClick={() => onPickMany(pickedList, false)} className="text-xs font-semibold text-muted hover:text-fg hover:underline">
              {p.clear}
            </button>
          ) : null}
        </div>
      ) : null}

      {!current ? (
        <p role="status" className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {content.common.loadingMore}
        </p>
      ) : rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">{current.everyone === 0 && !search ? p.none : only && !search ? p.noneChosen : fillTemplate(p.noMatch, { query: search })}</p>
      ) : (
        <div className="max-h-80 overflow-y-auto overscroll-contain">
          <ul className="divide-y divide-border">
            {rows.map((person) => {
              const on = isPicked(person);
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
                        onChange={(event) => void pick(person, event.target.checked)}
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
          </ul>
          <div className="pb-3">
            <LoadMore shown={rows.length} total={current.total} more={rows.length < current.total} loading={loadingMore} onMore={() => void more()} />
          </div>
        </div>
      )}
    </div>
  );
}
