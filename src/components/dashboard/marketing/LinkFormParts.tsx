"use client";

import { BookOpenText, House, LayoutGrid, Wand2 } from "lucide-react";
import type { ReactNode } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { LINK_TOOLS } from "@/config/marketing.config";
import { cn } from "@/lib/utils/cn";
import type { LinkPageKind, Locale } from "@/types";
import type { DashboardContent } from "../dashboard.schema";

/** New link's and Edit's shared pieces: the page picker, the occasion with past ones, and the offer code. */

type Words = DashboardContent["marketing"];

export const fieldClass =
  "mt-1.5 h-11 w-full rounded-2xl border border-border bg-surface px-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm";

/** A choice chip (language, consultation, tool, occasion, code). */
export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-9 rounded-full border px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        active ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg hover:border-accent-ink/50",
      )}
    >
      {children}
    </button>
  );
}

const PAGE_KINDS: readonly { kind: LinkPageKind; icon: typeof House; picture: string }[] = [
  { kind: "home", icon: House, picture: "from-brand-indigo to-primary" },
  { kind: "services", icon: LayoutGrid, picture: "from-primary to-accent/80" },
  { kind: "service", icon: BookOpenText, picture: "from-accent to-brand-gold" },
  { kind: "tool", icon: Wand2, picture: "from-emerald-600 to-sky-600" },
];

export type PageChoice = { kind: LinkPageKind; service: string | null; tool: string; lang: Locale };

/** Which page the link opens: a picture card per kind, then the consultation or tool, then the language. */
export function PagePicker({
  words,
  services,
  value,
  onChange,
}: {
  words: Words;
  services: readonly { slug: string; name: string }[];
  value: PageChoice;
  onChange: (next: PageChoice) => void;
}) {
  const w = words.sheet.page;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5">
        {PAGE_KINDS.map(({ kind, icon: Icon, picture }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={value.kind === kind}
            onClick={() => onChange({ ...value, kind })}
            className={cn(
              "overflow-hidden rounded-2xl border text-left transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              value.kind === kind ? "border-primary shadow-md ring-1 ring-primary" : "border-border hover:border-accent-ink/50",
            )}
          >
            <span aria-hidden className={cn("relative flex h-20 items-end gap-1.5 bg-gradient-to-br p-3", picture)}>
              <Icon className="size-6 text-white/90" />
              <span className="mb-1 h-1.5 w-12 rounded-full bg-white/50" />
              <span className="mb-1 h-1.5 w-6 rounded-full bg-white/30" />
            </span>
            <span className="block bg-surface p-3">
              <span className="block text-sm font-semibold text-fg">{w.kinds[kind]}</span>
              <span className="block text-xs text-muted">{w.hints[kind]}</span>
            </span>
          </button>
        ))}
      </div>
      {value.kind === "service" ? (
        <div>
          <p className="text-sm font-medium text-fg">{w.pickService}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {services.map((item) => (
              <Chip key={item.slug} active={value.service === item.slug} onClick={() => onChange({ ...value, service: item.slug })}>
                {item.name}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      {value.kind === "tool" ? (
        <div>
          <p className="text-sm font-medium text-fg">{w.pickTool}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {LINK_TOOLS.map((item) => (
              <Chip key={item} active={value.tool === item} onClick={() => onChange({ ...value, tool: item })}>
                {w.tools[item]}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      <div>
        <p className="text-sm font-medium text-fg">{w.language}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {i18nConfig.locales.map((item) => (
            <Chip key={item} active={value.lang === item} onClick={() => onChange({ ...value, lang: item })}>
              {w.langs[item]}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The occasion ("Diwali 2026"), with the ones used before a tap away. */
export function OccasionField({ words, value, onChange, occasions }: { words: Words; value: string; onChange: (next: string) => void; occasions: readonly string[] }) {
  const w = words.sheet.name;
  return (
    <div>
      <label className="block text-sm font-medium text-fg">
        {w.occasion}
        <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={w.occasionPlaceholder} maxLength={60} className={fieldClass} />
      </label>
      <p className="mt-1 text-xs text-muted">{w.occasionHint}</p>
      {occasions.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {occasions.slice(0, 6).map((item) => (
            <Chip key={item} active={value.trim().toLowerCase() === item.toLowerCase()} onClick={() => onChange(item)}>
              {item}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The offer code the link fills in at the pay step (owners see the codes; none for the team). */
export function CodePicker({ words, value, onChange, codes }: { words: Words; value: string | null; onChange: (next: string | null) => void; codes: readonly string[] }) {
  const w = words.sheet.name;
  const shown = value && !codes.includes(value) ? [value, ...codes] : codes;
  if (shown.length === 0) return null;
  return (
    <div>
      <p className="text-sm font-medium text-fg">{w.code}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Chip active={value === null} onClick={() => onChange(null)}>
          {w.noCode}
        </Chip>
        {shown.map((item) => (
          <Chip key={item} active={value === item} onClick={() => onChange(item)}>
            {item}
          </Chip>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">{w.codeHint}</p>
    </div>
  );
}

/** The link as it will be, updating as they choose. */
export function LinkPreview({ label, url }: { label: string; url: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1.5 break-all rounded-2xl bg-subtle px-3 py-2 font-mono text-xs text-fg">{url}</p>
    </div>
  );
}
