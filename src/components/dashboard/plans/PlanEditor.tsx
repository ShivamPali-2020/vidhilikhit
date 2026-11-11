"use client";

import { Archive, ArrowLeft, Check, CircleDashed, Gift, Layers, Minus, Plus, RotateCcw, RotateCw, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { PlanCard } from "@/components/common/plans/PlanCard";
import { i18nConfig } from "@/config/i18n.config";
import { archivePlan, deletePlan, loadPlan, savePlan, type PlanFields } from "@/lib/dashboard/subscriptions-data";
import { getSupabase } from "@/lib/supabase/client";
import { cleanPlanLines, PLAN_LIMITS, planWordsIn, planWorthPaise, totalCredits } from "@/lib/subscriptions/plans";
import { fillTemplate, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels, PlanLabels, PlanLine, PlanWords } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Ask } from "../ui/Ask";
import { Panel, Segmented, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { validityText } from "./plan-words";

/** A consultation a plan's line can give credits for. */
export type PlanService = { slug: string; name: string; priceInr: number; combo: boolean };

/** The website's words in one language, for the preview card. */
export type PlanPreviewLabels = { plans: PlanLabels; offers: OfferLabels; names: Record<string, string> };

const EMPTY: PlanFields = {
  name: { en: "" },
  description: null,
  ribbon: null,
  pricePaise: 0,
  worthPaise: null,
  validity: { count: 6, unit: "months" },
  lines: [],
  shown: false,
  active: true,
};
const QUICK_PERCENTS = [10, 15, 20, 25] as const;
const PRESETS = [
  { count: 1, unit: "months" },
  { count: 3, unit: "months" },
  { count: 6, unit: "months" },
  { count: 12, unit: "months" },
  { count: 30, unit: "days" },
] as const;

const lineId = (lines: readonly PlanLine[]) => {
  for (let n = lines.length + 1; ; n += 1) if (!lines.some((line) => line.id === `l${n}`)) return `l${n}`;
};
const comparable = (fields: PlanFields) => JSON.stringify(fields);
/** A price in whole rupees ending in 99 (₹8,437 → ₹8,399), never below ₹99. */
const endIn99 = (paise: number) => Math.max(9_900, Math.floor(paise / 10_000) * 10_000 - 100);

/** Words in one language changed: English is kept even when empty (it's required), the others dropped when empty. */
const withWords = (words: PlanWords | null, language: Locale, value: string): PlanWords | null => {
  const base: PlanWords = words ?? { en: "" };
  if (language === "en") return { ...base, en: value };
  const next = { ...base };
  if (value.trim()) next[language] = value;
  else delete next[language];
  return next;
};
/** Optional words: none at all when English and the others are empty. */
const optional = (words: PlanWords | null) => (words && (words.en.trim() || words.hi?.trim() || words.mr?.trim()) ? words : null);

/**
 * One plan (`/dashboard/plan/?id=…`, `?new=1`), owners only. A new one starts
 * from an idea (family pack, marriage season…) or blank. Then a one-line
 * summary that follows every change; **Words** in each language; the
 * **Consultations in it** (lines: one consultation, or a pool shared by
 * several, each with credits and its worth); **Price and length** (Worth from
 * today's prices, quick discounts, End in 99, presets); **Who can get it**;
 * beside them the card as clients see it and **Ready to go live**. Saved
 * with the save bar; clients who already have it keep theirs as it was.
 * Archive (nobody new gets it) or delete one nobody has had.
 */
export function PlanEditor({ services, previews }: { services: PlanService[]; previews: Record<Locale, PlanPreviewLabels> }) {
  const { content } = useDashboard();
  const e = content.plan;
  const p = content.plans;
  const toast = useToast();
  const router = useRouter();
  const [address, setAddress] = useState<{ id: string | null } | null>(null);
  const [load, setLoad] = useState<{ status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; id: string | null; saved: PlanFields; archived: boolean }>({ status: "loading" });
  const [draft, setDraft] = useState<PlanFields | null>(null);
  const [started, setStarted] = useState(false);
  const [language, setLanguage] = useState<Locale>("en");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const readAddress = useEffectEvent(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    setAddress({ id });
    // A new plan: nothing to load.
    if (!id) {
      setLoad({ status: "ready", id: null, saved: EMPTY, archived: false });
      setDraft(EMPTY);
    }
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const id = address?.id;
    if (!id) return;
    let active = true;
    loadPlan(id).then(
      (plan) => {
        if (!active) return;
        if (!plan) return setLoad({ status: "missing" });
        const fields: PlanFields = {
          name: plan.name,
          description: plan.description,
          ribbon: plan.ribbon,
          pricePaise: plan.pricePaise,
          worthPaise: plan.worthPaise,
          validity: plan.validity,
          lines: plan.lines,
          shown: plan.shown,
          active: plan.active,
        };
        setLoad({ status: "ready", id: plan.id, saved: fields, archived: Boolean(plan.archivedAt) });
        setDraft(fields);
        setStarted(true);
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [address, attempt]);

  const back = (
    <Link href="/dashboard/plans/?view=plans" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline">
      <ArrowLeft className="size-4" aria-hidden />
      {e.back}
    </Link>
  );

  if (load.status !== "ready" || !draft) {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{content.gate.error}</p>
            <Button variant="secondary" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {load.status === "missing" ? e.notFound : e.loading}
          </p>
        )}
      </div>
    );
  }

  const isNew = load.id === null;
  const set = (change: Partial<PlanFields>) => setDraft({ ...draft, ...change });
  const prices = new Map(services.map((service) => [service.slug, service.priceInr * 100]));
  // The suggestion from today's prices, and the Worth actually shown (Siddhesh's typed one when he set it).
  const suggested = planWorthPaise(draft.lines, prices);
  const worth = draft.worthPaise ?? suggested;
  const count = totalCredits(draft.lines);
  const nameOk = draft.name.en.trim().length > 0;
  const linesOk = draft.lines.length > 0 && draft.lines.every((line) => line.services.length > 0 && line.credits >= 1);
  const priceOk = Number.isInteger(draft.pricePaise) && draft.pricePaise >= 0 && draft.pricePaise <= PLAN_LIMITS.maxPricePaise;
  const worthOk = draft.worthPaise === null || (Number.isInteger(draft.worthPaise) && draft.worthPaise >= 0 && draft.worthPaise <= PLAN_LIMITS.maxPricePaise);
  const validityOk = Number.isInteger(draft.validity.count) && draft.validity.count >= 1 && draft.validity.count <= (draft.validity.unit === "months" ? PLAN_LIMITS.maxMonths : PLAN_LIMITS.maxDays);
  const valid = nameOk && linesOk && priceOk && worthOk && validityOk;
  const dirty = (isNew && started) || comparable(draft) !== comparable(load.saved);
  const problem = (show: boolean, text: string) => (tried && show ? <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{text}</p> : null);

  const startFrom = (idea: (typeof e.ideas.list)[number] | null) => {
    const known = new Set(services.map((service) => service.slug));
    setDraft({
      ...EMPTY,
      name: { en: idea?.name ?? "" },
      description: idea ? { en: idea.text } : null,
      validity: idea ? { count: idea.validity.count, unit: idea.validity.unit } : EMPTY.validity,
      lines: idea ? cleanPlanLines(idea.lines.map((line, index) => ({ id: `l${index + 1}`, ...line })), known) : [],
    });
    setStarted(true);
    setTried(false);
  };

  // A new plan begins with its ideas.
  if (isNew && !started) {
    return (
      <div className="space-y-6">
        {back}
        <header>
          <h1 className="font-display text-3xl font-semibold text-fg">{e.newTitle}</h1>
          <p className="mt-1 text-muted">{e.ideas.text}</p>
        </header>
        <Panel title={e.ideas.title}>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {e.ideas.list.map((idea) => (
              <li key={idea.name}>
                <button
                  type="button"
                  onClick={() => startFrom(idea)}
                  className="group flex h-full w-full flex-col rounded-2xl border border-border bg-bg p-4 text-left transition hover:-translate-y-0.5 hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="flex items-center gap-2 font-semibold text-fg">
                    <Sparkles className="size-4 text-accent-ink transition-transform group-hover:rotate-12" aria-hidden />
                    {idea.name}
                  </span>
                  <span className="mt-1 text-sm text-muted">{idea.text}</span>
                  <span className="mt-2 text-xs font-medium text-accent-ink">
                    {fillTemplate(p.consultations, { count: idea.lines.reduce((sum, line) => sum + line.credits, 0) })} · {validityText(idea.validity, p)}
                  </span>
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => startFrom(null)}
                className="flex h-full min-h-28 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-bg p-4 text-sm font-semibold text-fg transition hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Plus className="size-4" aria-hidden />
                {e.ideas.blank}
              </button>
            </li>
          </ul>
        </Panel>
      </div>
    );
  }

  const setLine = (id: string, change: Partial<PlanLine>) => set({ lines: draft.lines.map((line) => (line.id === id ? { ...line, ...change } : line)) });
  const toggleService = (line: PlanLine, slug: string) =>
    setLine(line.id, { services: line.services.includes(slug) ? line.services.filter((item) => item !== slug) : [...line.services, slug].slice(0, PLAN_LIMITS.maxServicesPerLine) });

  const save = async () => {
    setTried(true);
    if (!valid) {
      toast({ text: e.invalid, tone: "error" });
      return;
    }
    setSaving(true);
    try {
      const fields: PlanFields = {
        ...draft,
        name: { ...draft.name, en: draft.name.en.trim() },
        description: optional(draft.description),
        ribbon: optional(draft.ribbon),
      };
      const plan = await savePlan(load.id, fields);
      setLoad({ status: "ready", id: plan.id, saved: fields, archived: Boolean(plan.archivedAt) });
      setDraft(fields);
      setTried(false);
      if (isNew) router.replace(`/dashboard/plan/?id=${plan.id}`);
      toast({ text: e.saved });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const archive = async (archived: boolean) => {
    if (!load.id) return;
    try {
      await archivePlan(load.id, archived);
      setLoad({ ...load, archived });
      toast({ text: archived ? e.danger.archived : e.danger.restored });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    }
  };

  const remove = async () => {
    if (!load.id) return;
    setAsking(false);
    try {
      // A plan somebody had keeps its record: only archiving.
      const supabase = await getSupabase();
      const { count: given, error } = await supabase.from("client_subscriptions").select("id", { count: "exact", head: true }).eq("plan_id", load.id);
      if (error) throw error;
      if ((given ?? 0) > 0) {
        toast({ text: e.danger.inUse, tone: "error" });
        return;
      }
      await deletePlan(load.id);
      toast({ text: e.danger.deleted });
      router.replace("/dashboard/plans/");
    } catch {
      toast({ text: content.common.error, tone: "error" });
    }
  };

  const preview = previews[language];
  const s = e.summary;
  const summary = !nameOk || count === 0
    ? s.draft
    : [
        fillTemplate(s.lead, {
          count: count === 1 ? p.one : fillTemplate(p.consultations, { count }),
          price: formatPaise(draft.pricePaise, "en"),
          validity: validityText(draft.validity, p),
        }),
        draft.pricePaise === 0 ? s.free : worth && worth > draft.pricePaise ? fillTemplate(s.worth, { save: formatPaise(worth - draft.pricePaise, "en"), percent: Math.floor(((worth - draft.pricePaise) / worth) * 100) }) : "",
      ]
        .filter(Boolean)
        .join(" ");
  const ready = [
    { label: e.ready.name, ok: nameOk },
    { label: e.ready.lines, ok: linesOk },
    { label: e.ready.price, ok: priceOk },
    { label: e.ready.validity, ok: validityOk },
  ];
  const wordsField = (key: "name" | "description" | "ribbon", label: string, hint: string, max: number, area = false) => {
    const words = key === "name" ? draft.name : draft[key];
    const value = language === "en" ? (words?.en ?? "") : (words?.[language] ?? "");
    const change = (next: string) => set({ [key]: key === "name" ? (withWords(draft.name, language, next.slice(0, max)) ?? { en: "" }) : withWords(draft[key], language, next.slice(0, max)) });
    const id = `plan-${key}`;
    return (
      <div>
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
        {area ? (
          <textarea id={id} value={value} onChange={(event) => change(event.target.value)} rows={3} maxLength={max} className={cn(fieldClass, "min-h-20 resize-y")} />
        ) : (
          <input id={id} value={value} onChange={(event) => change(event.target.value)} maxLength={max} aria-invalid={(tried && key === "name" && !nameOk) || undefined} className={fieldClass} />
        )}
        <p className="mt-1.5 text-xs text-muted">{language !== "en" && !value && words?.en ? fillTemplate(e.words.missing, { language: content.booking.languages[language] }) : hint}</p>
        {key === "name" ? problem(!nameOk, e.ready.name) : null}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-24">
      {back}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold text-fg">{draft.name.en.trim() || e.newTitle}</h1>
          <p className="mt-2 max-w-2xl rounded-2xl bg-accent/10 px-4 py-2.5 text-sm text-fg" aria-live="polite">
            <Sparkles className="mr-1.5 inline size-4 text-accent-ink" aria-hidden />
            {summary}
          </p>
        </div>
        <Segmented label={e.words.title} value={language} onChange={setLanguage} options={i18nConfig.locales.map((locale) => ({ value: locale, label: content.booking.languages[locale] }))} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Panel title={e.words.title} text={e.words.text}>
            <div className="space-y-4">
              {wordsField("name", e.words.name, e.words.nameHint, PLAN_LIMITS.name)}
              {wordsField("description", e.words.description, e.words.descriptionHint, PLAN_LIMITS.description, true)}
              {wordsField("ribbon", e.words.ribbon, e.words.ribbonHint, PLAN_LIMITS.ribbon)}
            </div>
          </Panel>

          <Panel title={e.lines.title} text={e.lines.text}>
            <ul className="space-y-3">
              <AnimatePresence initial={false}>
                {draft.lines.map((line) => {
                  const linePrices = line.services.map((slug) => prices.get(slug)).filter((price): price is number => typeof price === "number");
                  const lineWorth = linePrices.length > 0 ? Math.min(...linePrices) * line.credits : null;
                  return (
                    <m.li key={line.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-border bg-bg p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", line.services.length > 1 ? "bg-brand-indigo text-brand-gold" : "bg-subtle text-muted")}>
                          {line.services.length > 1 ? <Layers className="size-3.5" aria-hidden /> : null}
                          {line.services.length > 1 ? e.lines.pool : e.lines.single}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-muted">{e.lines.credits}</span>
                          <div className="inline-flex items-center rounded-full border border-border bg-surface">
                            <button
                              type="button"
                              aria-label={`${e.lines.credits} −1`}
                              disabled={line.credits <= 1}
                              onClick={() => setLine(line.id, { credits: line.credits - 1 })}
                              className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30"
                            >
                              <Minus className="size-4" aria-hidden />
                            </button>
                            <span className="w-8 text-center font-display text-lg font-semibold tabular-nums text-fg">{line.credits}</span>
                            <button
                              type="button"
                              aria-label={`${e.lines.credits} +1`}
                              disabled={line.credits >= PLAN_LIMITS.maxCredits}
                              onClick={() => setLine(line.id, { credits: line.credits + 1 })}
                              className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30"
                            >
                              <Plus className="size-4" aria-hidden />
                            </button>
                          </div>
                          <button
                            type="button"
                            aria-label={e.lines.remove}
                            title={e.lines.remove}
                            onClick={() => set({ lines: draft.lines.filter((item) => item.id !== line.id) })}
                            className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        </div>
                      </div>
                      <p className="mt-3 text-sm font-medium text-fg">{e.lines.pick}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {services.map((service) => {
                          const on = line.services.includes(service.slug);
                          return (
                            <button
                              key={service.slug}
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggleService(line, service.slug)}
                              className={cn(
                                "inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                                on ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg hover:border-accent-ink/50",
                              )}
                            >
                              {on ? <Check className="size-3.5 shrink-0" aria-hidden /> : service.combo ? <Layers className="size-3.5 shrink-0 text-accent-ink" aria-hidden /> : null}
                              <span className="truncate">{service.name}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-xs text-muted">
                        {line.services.length === 0 ? <span className="text-rose-700 dark:text-rose-300">{e.lines.pickOne}</span> : lineWorth !== null ? fillTemplate(e.lines.worthLine, { worth: formatPaise(lineWorth, "en") }) : null}
                      </p>
                    </m.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                disabled={draft.lines.length >= PLAN_LIMITS.maxLines}
                onClick={() => set({ lines: [...draft.lines, { id: lineId(draft.lines), services: [], credits: 1 }] })}
              >
                <Plus className="size-4" aria-hidden />
                {e.lines.add}
              </Button>
              {count > 0 ? <span className="text-sm font-semibold text-fg">{fillTemplate(e.lines.total, { count })}</span> : null}
            </div>
            {problem(draft.lines.length === 0, e.lines.empty)}
          </Panel>

          <Panel title={e.price.title} text={e.price.text}>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>{e.price.worth}</span>
                <span
                  className={cn(
                    "mt-1.5 flex items-center overflow-hidden rounded-2xl border bg-accent/[0.06] focus-within:ring-2 focus-within:ring-accent/40",
                    draft.worthPaise !== null ? "border-accent-ink focus-within:border-accent-ink" : "border-dashed border-accent-ink/40 focus-within:border-accent-ink",
                  )}
                >
                  <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                  <input
                    inputMode="numeric"
                    value={draft.worthPaise !== null ? String(draft.worthPaise / 100) : ""}
                    placeholder={suggested !== null ? String(suggested / 100) : "0"}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, "").slice(0, 7);
                      set({ worthPaise: digits ? Number(digits) * 100 : null });
                    }}
                    aria-invalid={(tried && !worthOk) || undefined}
                    className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none"
                  />
                </span>
                <span className="mt-1.5 block text-xs text-muted">{draft.worthPaise !== null ? e.price.worthSet : e.price.worthHint}</span>
                {draft.worthPaise !== null ? (
                  <button
                    type="button"
                    onClick={() => set({ worthPaise: null })}
                    className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-dashed border-accent-ink/50 px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <RotateCcw className="size-3.5" aria-hidden />
                    {suggested !== null ? fillTemplate(e.price.worthReset, { worth: formatPaise(suggested, "en") }) : e.price.worthClear}
                  </button>
                ) : null}
              </label>
              <label className="block">
                <span className={labelClass}>{e.price.price}</span>
                <span className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40">
                  <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                  <input
                    inputMode="numeric"
                    value={draft.pricePaise ? String(draft.pricePaise / 100) : ""}
                    placeholder="0"
                    onChange={(event) => set({ pricePaise: Number(event.target.value.replace(/\D/g, "").slice(0, 7)) * 100 })}
                    aria-invalid={(tried && !priceOk) || undefined}
                    className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none"
                  />
                </span>
                <span className="mt-1.5 block text-xs text-muted">{e.price.priceHint}</span>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">{e.price.quick}</span>
              {QUICK_PERCENTS.map((percent) => (
                <button
                  key={percent}
                  type="button"
                  disabled={!worth}
                  onClick={() => worth && set({ pricePaise: Math.round((worth * (100 - percent)) / 100 / 100) * 100 })}
                  className="h-9 rounded-full border border-border bg-bg px-3 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                >
                  {fillTemplate(e.price.percentOff, { percent })}
                </button>
              ))}
              <button
                type="button"
                disabled={draft.pricePaise < 20_000}
                onClick={() => set({ pricePaise: endIn99(draft.pricePaise) })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-accent-ink/50 px-3 text-sm font-medium text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
              >
                <Wand2 className="size-3.5" aria-hidden />
                {e.price.round}
              </button>
            </div>
            <div className="mt-5 border-t border-border pt-5">
              <span className={labelClass}>{e.price.validity}</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <input
                  inputMode="numeric"
                  aria-label={e.price.validity}
                  value={draft.validity.count ? String(draft.validity.count) : ""}
                  onChange={(event) => set({ validity: { ...draft.validity, count: Number(event.target.value.replace(/\D/g, "").slice(0, 4)) } })}
                  aria-invalid={(tried && !validityOk) || undefined}
                  className={cn(fieldClass, "w-24 text-center")}
                />
                <Segmented label={e.price.validity} value={draft.validity.unit} onChange={(unit) => set({ validity: { ...draft.validity, unit } })} options={(["months", "days"] as const).map((unit) => ({ value: unit, label: e.price.unit[unit] }))} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">{e.price.presets}</span>
                {PRESETS.map((preset) => {
                  const on = draft.validity.count === preset.count && draft.validity.unit === preset.unit;
                  return (
                    <button
                      key={`${preset.count}${preset.unit}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ validity: { count: preset.count, unit: preset.unit } })}
                      className={cn(
                        "h-9 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        on ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                      )}
                    >
                      {validityText(preset, p)}
                    </button>
                  );
                })}
              </div>
              {problem(!validityOk, e.ready.validity)}
            </div>
          </Panel>

          <Panel title={e.visibility.title}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg px-4 py-3">
                <span>
                  <span className="block text-sm font-medium text-fg">{e.visibility.active}</span>
                  <span className="block text-xs text-muted">{e.visibility.activeHint}</span>
                </span>
                <Switch checked={draft.active} onChange={(active) => set({ active })} label={e.visibility.active} />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg px-4 py-3">
                <span>
                  <span className="block text-sm font-medium text-fg">{e.visibility.shown}</span>
                  <span className="block text-xs text-muted">{e.visibility.shownHint}</span>
                </span>
                <Switch checked={draft.shown} onChange={(shown) => set({ shown })} label={e.visibility.shown} />
              </label>
            </div>
          </Panel>

          {!isNew ? (
            <Panel title={e.danger.title}>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 basis-60 text-sm text-muted">{e.danger.archiveText}</p>
                  <Button variant="secondary" onClick={() => void archive(!load.archived)}>
                    {load.archived ? <RotateCcw className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
                    {load.archived ? e.danger.restore : e.danger.archive}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <p className="min-w-0 flex-1 basis-60 text-sm text-muted">{e.danger.deleteText}</p>
                  <Button variant="ghost" onClick={() => setAsking(true)}>
                    <Trash2 className="size-4" aria-hidden />
                    {e.danger.delete}
                  </Button>
                </div>
                <AnimatePresence>{asking ? <Ask text={e.danger.deleteAsk} yes={e.danger.delete} no={content.common.discard} onYes={() => void remove()} onNo={() => setAsking(false)} danger /> : null}</AnimatePresence>
              </div>
            </Panel>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div>
            <p className="text-sm font-semibold text-fg">{e.preview.title}</p>
            <p className="text-xs text-muted">{e.preview.text}</p>
          </div>
          <PlanCard
            name={planWordsIn(draft.name, language) || e.newTitle}
            description={planWordsIn(draft.description, language) || undefined}
            ribbon={planWordsIn(draft.ribbon, language) || undefined}
            pricePaise={draft.pricePaise}
            worthPaise={worth}
            validity={draft.validity}
            lines={draft.lines.filter((line) => line.services.length > 0)}
            names={preview.names}
            labels={preview.plans}
            offerLabels={preview.offers}
            locale={language}
          />
          <div className="rounded-3xl border border-border bg-surface p-4">
            <p className="text-sm font-semibold text-fg">{e.ready.title}</p>
            <ul className="mt-2 space-y-1.5">
              {ready.map((item) => (
                <li key={item.label} className={cn("flex items-center gap-2 text-sm", item.ok ? "text-fg" : "text-muted")}>
                  {item.ok ? <Check className="size-4 text-emerald-600" aria-hidden /> : <CircleDashed className="size-4" aria-hidden />}
                  {item.label}
                </li>
              ))}
            </ul>
          </div>
          {!isNew && !dirty && !load.archived && draft.active ? (
            <Link href={`/dashboard/subscription/new/?plan=${load.id}`} className={cn(buttonClasses(), "w-full")}>
              <Gift className="size-4" aria-hidden />
              {e.giveIt}
            </Link>
          ) : null}
        </aside>
      </div>

      <SaveBar open={dirty} saving={saving} canSave onSave={save} onDiscard={() => (isNew ? setStarted(false) : setDraft(load.saved))} labels={content.common} />
    </div>
  );
}
