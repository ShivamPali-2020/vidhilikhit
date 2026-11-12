"use client";

import { ArrowRight, Bookmark, ExternalLink, Loader2, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { deleteKundli } from "@/lib/account/account-data";
import { writeBirth } from "@/lib/astro/birth-link";
import { formatClockTime, formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountContent, BirthDetails, Locale, SavedKundli, UiDictionary } from "@/types";

type SavedKundlisProps = {
  kundlis: SavedKundli[];
  /** Updates the list held by the account page. */
  onChange: (update: (kundlis: SavedKundli[]) => SavedKundli[]) => void;
  content: AccountContent["account"]["kundlis"];
  formLabels: UiDictionary["tools"]["form"];
  locale: Locale;
  variant?: "full" | "summary";
  onViewAll?: () => void;
  seeAllLabel?: string;
  className?: string;
};

/** The Kundli page with these details in its link, so it opens straight into the chart. */
const kundliLink = (birth: BirthDetails) => {
  const params = new URLSearchParams();
  writeBirth(params, birth);
  return `/kundli/#${params.toString()}`;
};

/** Charts kept in the account: open one in the Kundli tool, or remove it. */
export function SavedKundlis({
  kundlis,
  onChange,
  content,
  formLabels,
  locale,
  variant = "full",
  onViewAll,
  seeAllLabel,
  className,
}: SavedKundlisProps) {
  const [removing, setRemoving] = useState<string | null>(null);
  const summary = variant === "summary";
  const visible = summary ? kundlis.slice(0, 3) : kundlis;

  const remove = async (kundli: SavedKundli) => {
    setRemoving(kundli.id);
    try {
      await deleteKundli(kundli.id);
      onChange((list) => list.filter((item) => item.id !== kundli.id));
    } finally {
      setRemoving(null);
    }
  };

  return (
    <section
      aria-labelledby="account-kundlis"
      className={cn("flex h-full flex-col justify-between rounded-[2rem] border border-border bg-surface p-5 md:p-6", className)}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="account-kundlis" className="flex items-center gap-2 font-display text-xl font-semibold text-fg md:text-2xl">
            <Bookmark className="size-5 text-accent-ink" aria-hidden />
            {content.title}
            {kundlis.length > 0 ? (
              <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold tabular-nums text-muted">
                {kundlis.length}
              </span>
            ) : null}
          </h2>
          {summary && kundlis.length > 0 && onViewAll && seeAllLabel ? (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {seeAllLabel}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          ) : !summary && kundlis.length > 0 ? (
            <ButtonLink href={content.emptyCta.href} locale={locale} variant="secondary" className="h-10 px-4">
              <Sparkles className="size-3.5" aria-hidden />
              {content.emptyCta.label}
            </ButtonLink>
          ) : null}
        </div>

        {kundlis.length === 0 ? (
          <div className="mt-5 rounded-2xl bg-subtle px-5 py-8 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
              <Sparkles className="size-6" aria-hidden />
            </span>
            <p className="mt-3 text-fg">{content.empty}</p>
            <ButtonLink href={content.emptyCta.href} locale={locale} variant="secondary" className="mt-4">
              {content.emptyCta.label}
            </ButtonLink>
          </div>
        ) : summary ? (
          <ul className="mt-4 divide-y divide-border/70">
            {visible.map((kundli) => (
              <li key={kundli.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-fg">{kundli.label}</p>
                  <p className="truncate text-xs text-muted sm:text-sm">
                    {formatLongDate(kundli.birth.date, locale)} · {formatClockTime(kundli.birth.time, formLabels.picker)} ·{" "}
                    {kundli.birth.place.name.split(",")[0]}
                  </p>
                </div>
                <LocalizedLink
                  href={kundliLink(kundli.birth)}
                  locale={locale}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-bg px-3 text-sm font-medium text-accent-ink transition-colors hover:border-accent-ink/50"
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                  {content.open}
                </LocalizedLink>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((kundli) => (
              <li
                key={kundli.id}
                className="group flex flex-col justify-between gap-4 rounded-2xl border border-border bg-bg p-4 transition-colors hover:border-accent-ink/40"
              >
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-ink">
                    <Sparkles className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-semibold text-fg">{kundli.label}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {formatLongDate(kundli.birth.date, locale)} · {formatClockTime(kundli.birth.time, formLabels.picker)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">{kundli.birth.place.name.split(",")[0]}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <LocalizedLink
                    href={kundliLink(kundli.birth)}
                    locale={locale}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-subtle px-3.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                    {content.open}
                  </LocalizedLink>
                  <button
                    type="button"
                    onClick={() => void remove(kundli)}
                    disabled={removing === kundli.id}
                    aria-label={`${content.remove}: ${kundli.label}`}
                    className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-rose-700 disabled:opacity-50 dark:hover:text-rose-300"
                  >
                    {removing === kundli.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
