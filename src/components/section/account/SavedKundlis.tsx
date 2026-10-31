"use client";

import { Bookmark, ExternalLink, Loader2, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { deleteKundli } from "@/lib/account/account-data";
import { writeBirth } from "@/lib/astro/birth-link";
import { formatClockTime, formatLongDate } from "@/lib/format";
import type { AccountContent, BirthDetails, Locale, SavedKundli, UiDictionary } from "@/types";

type SavedKundlisProps = {
  kundlis: SavedKundli[];
  /** Updates the list held by the account page. */
  onChange: (update: (kundlis: SavedKundli[]) => SavedKundli[]) => void;
  content: AccountContent["account"]["kundlis"];
  formLabels: UiDictionary["tools"]["form"];
  locale: Locale;
};

/** The Kundli page with these details in its link, so it opens straight into the chart. */
const kundliLink = (birth: BirthDetails) => {
  const params = new URLSearchParams();
  writeBirth(params, birth);
  return `/kundli/#${params.toString()}`;
};

/** Charts kept in the account: open one in the Kundli tool, or remove it. */
export function SavedKundlis({ kundlis, onChange, content, formLabels, locale }: SavedKundlisProps) {
  const [removing, setRemoving] = useState<string | null>(null);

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
    <section aria-labelledby="account-kundlis" className="rounded-[2rem] border border-border bg-surface p-5 md:p-7">
      <h2 id="account-kundlis" className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
        <Bookmark className="size-5 text-accent-ink" aria-hidden />
        {content.title}
      </h2>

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
      ) : (
        <ul className="mt-5 divide-y divide-border/70">
          {kundlis.map((kundli) => (
            <li key={kundli.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate font-semibold text-fg">{kundli.label}</p>
                <p className="text-sm text-muted">
                  {formatLongDate(kundli.birth.date, locale)} · {formatClockTime(kundli.birth.time, formLabels.picker)} ·{" "}
                  {kundli.birth.place.name.split(",")[0]}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <LocalizedLink
                  href={kundliLink(kundli.birth)}
                  locale={locale}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-accent-ink hover:bg-subtle"
                >
                  <ExternalLink className="size-4" aria-hidden />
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
    </section>
  );
}
