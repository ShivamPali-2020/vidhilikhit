"use client";

import { ArrowLeft, Check, CircleDashed, Copy, CopyPlus, Layers, Link2, Minus, Plus, RotateCw, Sparkles, Video, Wand2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { ComboFields, type ComboDraft, type ComboFieldLabels } from "@/components/common/combo/ComboFields";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { ConsultationCard } from "@/components/section/consultations/ConsultationCard";
import type { ConsultationLabels } from "@/components/section/consultations/types";
import { i18nConfig } from "@/config/i18n.config";
import { serviceCategories, serviceIcons } from "@/config/services.config";
import { comboTextSchema } from "@/lib/catalog/schemas";
import { SERVICE_LIMITS, SLUG, type LiveService } from "@/lib/catalog/service-overrides";
import { comboCardInfo, partNamesOf } from "@/lib/combos/card";
import { comboWorth, COMBO_LIMITS, fieldsOf, sectionsOf } from "@/lib/combos/combo";
import { loadAvailability } from "@/lib/dashboard/availability-data";
import { endIn99, fitsHours, ideaForm, ideaText, longestStretches, priceAtDiscount, savingPercent, type DayStretch } from "@/lib/dashboard/combo-draft";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { weekdayName } from "@/lib/dashboard/hours";
import { emptyComboText, SERVICE_KEYS, SERVICES_KEY, servicesDoc, servicesFrom, slugFrom, textKey, textsDoc, textsFrom } from "@/lib/dashboard/services-draft";
import { fillTemplate, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ComboConfig, ComboWords, ContentDocument, Locale, ServiceCategory, ServiceText, UiDictionary } from "@/types";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { ChoiceChips, Panel, Segmented, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { SmartText } from "../writing/SmartText";
import { FormBuilder } from "./FormBuilder";
import { ListEditor } from "./ListEditor";

/** The website's words in one language, for the live preview of the card and the form. */
export type ComboPreviewLabels = {
  card: ConsultationLabels;
  combo: UiDictionary["services"]["combo"];
  duration: string;
  fields: ComboFieldLabels;
  formHint: string;
};

type Combo = LiveService & { combo: ComboConfig };
type Texts = Record<Locale, ServiceText | null>;
type Draft = { service: Combo; texts: Texts; slugEdited: boolean };
type Documents = Record<string, ContentDocument | undefined>;
type Address = { slug: string | null; isNew: boolean; from: string | null };
type Load = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; documents: Documents; isNew: boolean; saved: Draft };

const LENGTHS = [30, 45, 60, 75, 90, 120] as const;
const QUICK_PERCENTS = [10, 15, 20, 25] as const;

const NEW_COMBO: Combo = {
  slug: "",
  priceInr: 0,
  durationMinutes: 60,
  categories: ["life"],
  icon: "chart",
  asks: "question",
  hidden: false,
  combo: { consultations: 2, form: [] },
};

/** Words with spaces trimmed and empty points left out (what gets saved). */
const cleanText = (text: ServiceText): ServiceText => ({
  name: text.name.trim(),
  summary: text.summary.trim(),
  description: [],
  includes: text.includes.map((item) => item.trim()).filter(Boolean),
  keepReady: [],
});
const textOk = (text: ServiceText | null) => text !== null && comboTextSchema.safeParse(cleanText(text)).success;

const comparable = ({ service, texts }: Draft) =>
  JSON.stringify({
    service: { ...service, categories: [...service.categories].sort(), featured: Boolean(service.featured) },
    texts: i18nConfig.locales.map((locale) => texts[locale]),
  });
const draftsOf = (documents: Documents, key: string) => documents[key]?.draft ?? {};

/** The editor's state for a combo from the saved drafts (null when the slug isn't a combo). */
const draftFor = (documents: Documents, slug: string): Draft | null => {
  const service = servicesFrom(draftsOf(documents, SERVICES_KEY)).find((item) => item.slug === slug);
  if (!service?.combo) return null;
  const texts = Object.fromEntries(i18nConfig.locales.map((locale) => [locale, textsFrom(locale, draftsOf(documents, textKey(locale))).items[slug] ?? null])) as Texts;
  return { service: service as Combo, texts, slugEdited: true };
};

const priceInputClass = "flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40";

/**
 * One combo (`/dashboard/combo/?slug=…`, `?new=1`, or `?new=1&from=…` for a
 * copy): several consultations in one sitting that Siddhesh sets up himself.
 * A new one starts from an idea (a family pack, a marriage pack…) or blank.
 * Then: how many consultations, Worth and price (with quick discounts and
 * "End in 99"), the length (with whether it fits his hours), its own booking
 * form (`FormBuilder`), the words in each language, life areas, picture and
 * flags; a one-line summary, a "Ready to go live" list and, beside it all, a
 * phone showing the card or the form exactly as clients see them (the form
 * can be tried). Saved as drafts with the save bar; live after Publish.
 * Team members edit the words only.
 */
export function ComboEditor({ previews, shareBase, servicesUrl }: { previews: Record<Locale, ComboPreviewLabels>; shareBase: string | null; servicesUrl: string }) {
  const { content, isOwner } = useDashboard();
  const e = content.services.combo;
  const toast = useToast();
  const router = useRouter();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [address, setAddress] = useState<Address | null>(null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [started, setStarted] = useState(false);
  const [language, setLanguage] = useState<Locale>("en");
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [otherLength, setOtherLength] = useState(false);
  const [stretches, setStretches] = useState<DayStretch[] | null>(null);
  const [tab, setTab] = useState<"card" | "form">("card");
  const [tryAnswers, setTryAnswers] = useState<ComboDraft>({});

  const readAddress = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    setAddress({ slug: params.get("slug"), isNew: params.get("new") === "1", from: params.get("from") });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!address) return;
    let active = true;
    loadDocuments(SERVICE_KEYS).then(
      (rows) => {
        if (!active) return;
        const documents: Documents = Object.fromEntries(rows.map((row) => [row.key, row]));
        const found = address.slug ? draftFor(documents, address.slug) : null;
        if (!found && !address.isNew) return setLoad({ status: "missing" });
        const blank: Draft = { service: NEW_COMBO, texts: { en: emptyComboText(), hi: null, mr: null }, slugEdited: false };
        // "Make a copy": the combo's everything, a new name and address.
        const source = !found && address.from ? draftFor(documents, address.from) : null;
        const copied: Draft | null = source
          ? {
              service: { ...structuredClone(source.service), slug: "", hidden: true },
              texts: { ...structuredClone(source.texts), en: { ...(source.texts.en ?? emptyComboText()), name: fillTemplate(e.share.copyOf, { name: source.texts.en?.name ?? "" }).slice(0, 80) } },
              slugEdited: false,
            }
          : null;
        if (copied) copied.service.slug = slugFrom(copied.texts.en?.name ?? "");
        const saved = found ?? blank;
        setLoad({ status: "ready", documents, isNew: !found, saved });
        setDraft(copied ?? saved);
        setStarted(Boolean(found || copied));
        setOtherLength(!LENGTHS.includes((copied ?? saved).service.durationMinutes as (typeof LENGTHS)[number]));
      },
      () => active && setLoad({ status: "error" }),
    );
    // His opening hours, for "Fits on 5 of your 6 open days" (left out if they can't be read).
    loadAvailability().then(
      ({ settings }) => active && setStretches(longestStretches(settings.hours)),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [address, attempt, e.share.copyOf]);

  const back = (
    <Link href="/dashboard/services/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      {e.back}
    </Link>
  );

  if (load.status !== "ready" || !draft) {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "missing" || load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{load.status === "missing" ? e.notFound : content.gate.error}</p>
            {load.status === "error" ? (
              <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
                <RotateCw className="size-4" aria-hidden />
                {content.gate.retry}
              </Button>
            ) : null}
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {e.loading}
          </p>
        )}
      </div>
    );
  }

  const { documents, isNew, saved } = load;
  if (isNew && !isOwner) {
    return (
      <div className="space-y-4">
        {back}
        <p className="rounded-3xl border border-border bg-surface p-6 text-center text-muted">{e.teamNote}</p>
      </div>
    );
  }

  const { service, texts } = draft;
  const combo = service.combo;
  const english = textsFrom("en", draftsOf(documents, textKey("en")));
  const others = servicesFrom(draftsOf(documents, SERVICES_KEY)).filter((item) => item.slug !== saved.service.slug);
  const dirty = (isNew && started) || comparable(draft) !== comparable(saved);

  // Every idea's words are English: picking one replaces the draft (the address follows its name).
  const startFrom = (idea: (typeof e.ideas.list)[number] | null) => {
    const text = idea ? ideaText(idea) : emptyComboText();
    setDraft({
      service: {
        ...NEW_COMBO,
        slug: idea ? slugFrom(idea.name) : "",
        durationMinutes: idea?.durationMinutes ?? NEW_COMBO.durationMinutes,
        combo: { consultations: idea?.consultations ?? 2, form: idea ? ideaForm(idea) : [], ...(idea?.ribbon ? { ribbon: { en: idea.ribbon } } : {}) },
      },
      texts: { en: text, hi: null, mr: null },
      slugEdited: false,
    });
    setOtherLength(!LENGTHS.includes((idea?.durationMinutes ?? NEW_COMBO.durationMinutes) as (typeof LENGTHS)[number]));
    setTryAnswers({});
    setStarted(true);
    setTried(false);
  };

  // What needs fixing before saving.
  const priceOk = Number.isInteger(service.priceInr) && service.priceInr >= SERVICE_LIMITS.minPrice && service.priceInr <= SERVICE_LIMITS.maxPrice;
  const lengthOk = Number.isInteger(service.durationMinutes) && service.durationMinutes >= SERVICE_LIMITS.minMinutes && service.durationMinutes <= SERVICE_LIMITS.maxMinutes;
  const slugProblem = !isNew ? null : !SLUG.test(service.slug) ? e.look.slugInvalid : others.some((item) => item.slug === service.slug) ? e.look.slugTaken : null;
  const formOk = fieldsOf(combo.form).every((field) => field.label.en.trim()) && sectionsOf(combo.form).every((section) => section.title.en.trim());
  const languageOk = (locale: Locale) => (locale === "en" ? textOk(texts.en) : texts[locale] === null || textOk(texts[locale]));
  const valid = priceOk && lengthOk && formOk && service.categories.length > 0 && !slugProblem && i18nConfig.locales.every(languageOk);

  const setService = (change: Partial<Combo>) => setDraft({ ...draft, service: { ...service, ...change } });
  const setCombo = (change: Partial<ComboConfig>) => setService({ combo: { ...combo, ...change } });
  // The singles it can cover (shown ones, at their saved prices), and its Worth: their prices added up once any are picked, else the typed one.
  const singles = others.filter((item) => !item.combo && !item.hidden);
  const worthInr = comboWorth(combo, singles);
  const togglePart = (slug: string) => {
    const parts = combo.parts?.includes(slug) ? combo.parts.filter((item) => item !== slug) : [...(combo.parts ?? []), slug].slice(0, COMBO_LIMITS.maxParts);
    const next: ComboConfig = { ...combo, parts };
    if (parts.length === 0) delete next.parts;
    setService({ combo: next });
  };
  const text = texts[language];
  const setText = (change: Partial<ServiceText>) => {
    const current = text ?? emptyComboText();
    const next: Texts = { ...texts, [language]: { ...current, ...change } };
    const slug = isNew && !draft.slugEdited && language === "en" && change.name !== undefined ? slugFrom(change.name) : service.slug;
    setDraft({ ...draft, texts: next, service: { ...service, slug } });
  };
  const setRibbon = (value: string) => {
    const ribbon: ComboWords = { en: combo.ribbon?.en ?? "", ...combo.ribbon, [language]: value.slice(0, COMBO_LIMITS.ribbon) };
    if (language !== "en" && !value) delete ribbon[language];
    const next = { ...combo };
    if (ribbon.en.trim() || ribbon.hi || ribbon.mr) next.ribbon = ribbon;
    else delete next.ribbon;
    setService({ combo: next });
  };
  const toggleCategory = (category: ServiceCategory) =>
    setService({ categories: service.categories.includes(category) ? service.categories.filter((item) => item !== category) : [...service.categories, category] });

  const save = async () => {
    setTried(true);
    if (!valid) {
      toast({ text: e.invalid, tone: "error" });
      return;
    }
    setSaving(true);
    try {
      const updated: Documents = { ...documents };
      const list = servicesFrom(draftsOf(documents, SERVICES_KEY));
      // The ribbon keeps only its words (an empty English ribbon is none).
      const cleanCombo: ComboConfig = { ...combo, ...(combo.ribbon && !combo.ribbon.en.trim() ? { ribbon: undefined } : {}) };
      if (!cleanCombo.ribbon) delete cleanCombo.ribbon;
      const next: Combo = { ...service, combo: cleanCombo };
      const nextList = isNew ? [...list, next] : list.map((item) => (item.slug === next.slug ? next : item));
      const doc = servicesDoc(nextList);
      if (JSON.stringify(doc) !== JSON.stringify(draftsOf(documents, SERVICES_KEY))) updated[SERVICES_KEY] = await saveDraft(SERVICES_KEY, doc);
      for (const locale of i18nConfig.locales) {
        const words = texts[locale];
        if (!words) continue;
        const catalog = textsFrom(locale, draftsOf(documents, textKey(locale)));
        const nextDoc = textsDoc(locale, { ...catalog, items: { ...catalog.items, [service.slug]: cleanText(words) } });
        if (JSON.stringify(nextDoc) !== JSON.stringify(draftsOf(documents, textKey(locale)))) updated[textKey(locale)] = await saveDraft(textKey(locale), nextDoc);
      }
      const nowSaved = draftFor(updated, service.slug) ?? draft;
      setLoad({ status: "ready", documents: updated, isNew: false, saved: nowSaved });
      setDraft(nowSaved);
      setTried(false);
      refreshPublish();
      if (isNew) router.replace(`/dashboard/combo/?slug=${service.slug}`);
      toast({ text: e.saved, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  // ── The pieces shown ──
  const preview = previews[language];
  const shown = cleanText(text ?? texts.en ?? emptyComboText());
  const card = {
    slug: service.slug || "new-combo",
    name: shown.name || e.newTitle,
    summary: shown.summary,
    includes: shown.includes,
    icon: service.icon,
    categories: service.categories,
    featured: Boolean(service.featured),
    priceInr: service.priceInr || 0,
    price: formatInr(service.priceInr || 0, language),
    duration: fillTemplate(preview.duration, { minutes: service.durationMinutes || 0 }),
    bookHref: `/book/${service.slug}/`,
    detailHref: null,
    combo: comboCardInfo(
      { ...combo, ...(worthInr ? { worthInr } : {}) },
      service.priceInr || 0,
      language,
      preview.combo,
      partNamesOf(combo, singles.map((item) => ({ slug: item.slug, name: textsFrom(language, draftsOf(documents, textKey(language))).items[item.slug]?.name ?? english.items[item.slug]?.name ?? item.slug }))),
    ),
  };
  const stopLinks = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("a")) event.preventDefault();
  };

  const fieldCount = fieldsOf(combo.form).length;
  const sectionCount = sectionsOf(combo.form).length;
  const s = e.summary;
  const summary = !shown.name || !priceOk
    ? s.draft
    : [
        fillTemplate(s.lead, { count: combo.consultations, minutes: service.durationMinutes, price: formatInr(service.priceInr, "en") }),
        (worthInr ?? 0) > service.priceInr ? fillTemplate(s.saving, { save: formatInr((worthInr ?? 0) - service.priceInr, "en") }) : "",
        fieldCount === 0
          ? s.noForm
          : fillTemplate(sectionCount > 0 ? s.formSections : s.form, {
              fields: fieldCount === 1 ? s.oneField : fillTemplate(s.fields, { count: fieldCount }),
              sections: sectionCount === 1 ? s.oneSection : fillTemplate(s.sections, { count: sectionCount }),
            }),
      ]
        .filter(Boolean)
        .join(" ");

  const fit = stretches ? fitsHours(stretches, service.durationMinutes) : null;
  const percent = savingPercent(worthInr, service.priceInr);
  const ready = [
    { label: e.ready.words, ok: textOk(texts.en) },
    { label: e.ready.price, ok: priceOk },
    { label: e.ready.length, ok: lengthOk && (fit === null || fit.fits > 0) },
    { label: e.ready.form, ok: fieldCount > 0 && formOk },
  ];
  const translated = (["hi", "mr"] as const).filter((locale) => texts[locale] !== null && textOk(texts[locale])).length;
  const languageName = (locale: Locale) => i18nConfig.settings[locale].label;
  const title = shown.name || (isNew ? e.newTitle : (english.items[saved.service.slug]?.name ?? service.slug));
  const shareLink = shareBase ? `${shareBase}${saved.service.slug}/` : servicesUrl;
  const shareMessage = fillTemplate(e.share.message, { name: english.items[saved.service.slug]?.name ?? title, count: combo.consultations, price: formatInr(service.priceInr, "en"), link: shareLink });

  // ── The idea picker (a new combo, before anything is chosen) ──
  if (isNew && !started) {
    return (
      <div className="space-y-6">
        {back}
        <header className="relative overflow-hidden rounded-3xl bg-brand-indigo p-6 text-white sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-64 rounded-full bg-brand-gold/20 blur-3xl" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-gold">
            <Layers className="size-3.5" aria-hidden />
            {content.services.comboBadge}
          </span>
          <h1 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">{e.ideas.title}</h1>
          <p className="mt-2 max-w-xl text-white/80">{e.ideas.text}</p>
        </header>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {e.ideas.list.map((idea, index) => (
            <m.li key={idea.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }}>
              <button
                type="button"
                onClick={() => startFrom(idea)}
                className="group flex h-full w-full flex-col rounded-3xl border border-border bg-surface p-5 text-left transition duration-300 hover:-translate-y-1 hover:border-accent-ink/50 hover:shadow-[0_24px_60px_-30px_rgb(var(--c-primary)/0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span aria-hidden className="text-4xl transition-transform duration-300 group-hover:scale-110">
                  {idea.emoji}
                </span>
                <span className="mt-3 font-display text-xl font-semibold text-fg">{idea.title}</span>
                <span className="mt-1 text-sm text-muted">{idea.blurb}</span>
                <span className="mt-auto pt-4 text-xs font-semibold text-accent-ink">
                  {fillTemplate(e.ideas.consultations, { count: idea.consultations, minutes: idea.durationMinutes, fields: ideaForm(idea).flatMap((item) => (item.type === "section" ? item.fields : [item])).length })}
                </span>
              </button>
            </m.li>
          ))}
          <m.li initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: e.ideas.list.length * 0.06 }}>
            <button
              type="button"
              onClick={() => startFrom(null)}
              className="flex h-full w-full flex-col items-start rounded-3xl border border-dashed border-border bg-bg p-5 text-left transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="grid size-10 place-items-center rounded-2xl bg-subtle text-accent-ink">
                <Plus className="size-5" aria-hidden />
              </span>
              <span className="mt-3 font-display text-xl font-semibold text-fg">{e.ideas.blank}</span>
              <span className="mt-1 text-sm text-muted">{e.ideas.blankText}</span>
            </button>
          </m.li>
        </ul>
      </div>
    );
  }

  const problem = (show: boolean, message: string) => (tried && show ? <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{message}</p> : null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {back}
        {isNew ? (
          <button type="button" onClick={() => setStarted(false)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline">
            <Wand2 className="size-4" aria-hidden />
            {e.ideas.again}
          </button>
        ) : null}
      </div>

      <header className="relative overflow-hidden rounded-3xl bg-brand-indigo p-5 text-white sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-brand-gold/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/10 text-brand-gold ring-1 ring-white/20">
            <ServiceIcon name={service.icon} className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-gold">
              <Layers className="size-3.5" aria-hidden />
              {content.services.comboBadge}
            </p>
            <h1 className="break-words font-display text-2xl font-semibold sm:text-3xl">{title}</h1>
          </div>
          <Segmented
            label={e.words.title}
            value={language}
            onChange={setLanguage}
            options={i18nConfig.locales.map((locale) => ({ value: locale, label: `${languageName(locale)}${tried && !languageOk(locale) ? " •" : ""}` }))}
          />
        </div>
        <p className="relative mt-4 flex items-start gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm leading-relaxed text-white/90">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden />
          <span aria-live="polite">{summary}</span>
        </p>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {isOwner ? (
            <>
              <Panel title={e.setup.title}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className={labelClass}>{e.setup.consultations}</p>
                    <p className="text-xs text-muted">{fillTemplate(e.setup.consultationsHint, { count: combo.consultations })}</p>
                  </div>
                  <div className="flex items-center gap-1 rounded-full border border-border bg-bg p-1">
                    <button
                      type="button"
                      disabled={combo.consultations <= COMBO_LIMITS.minConsultations}
                      onClick={() => setCombo({ consultations: combo.consultations - 1 })}
                      aria-label={e.setup.fewer}
                      className="grid size-10 place-items-center rounded-full text-fg transition-colors hover:bg-subtle disabled:opacity-30"
                    >
                      <Minus className="size-4" aria-hidden />
                    </button>
                    <span className="flex w-16 justify-center overflow-hidden">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <m.span key={combo.consultations} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="font-display text-2xl font-semibold tabular-nums text-fg">
                          {combo.consultations}
                        </m.span>
                      </AnimatePresence>
                    </span>
                    <button
                      type="button"
                      disabled={combo.consultations >= COMBO_LIMITS.maxConsultations}
                      onClick={() => setCombo({ consultations: combo.consultations + 1 })}
                      aria-label={e.setup.more}
                      className="grid size-10 place-items-center rounded-full text-fg transition-colors hover:bg-subtle disabled:opacity-30"
                    >
                      <Plus className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </Panel>

              <Panel title={e.price.title} text={e.price.text}>
                <div className="mb-5">
                  <p className={labelClass}>{e.price.parts}</p>
                  <p className="text-xs text-muted">{e.price.partsHint}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {singles.map((item) => {
                      const on = Boolean(combo.parts?.includes(item.slug));
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          aria-pressed={on}
                          onClick={() => togglePart(item.slug)}
                          className={cn(
                            "inline-flex h-10 max-w-full items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            on ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                          )}
                        >
                          {on ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
                          <span className="truncate">{english.items[item.slug]?.name ?? item.slug}</span>
                          <span className={cn("shrink-0 tabular-nums", on ? "opacity-80" : "text-muted")}>{formatInr(item.priceInr, "en")}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  {combo.parts?.length ? (
                    <div>
                      <span className={labelClass}>{e.price.worth}</span>
                      <p className="mt-1.5 flex h-12 items-center rounded-2xl border border-dashed border-accent-ink/40 bg-accent/[0.06] px-4 text-lg font-semibold tabular-nums text-fg">
                        {worthInr ? formatInr(worthInr, "en") : "—"}
                      </p>
                      <span className="mt-1.5 block text-xs text-muted">{e.price.partsWorth}</span>
                    </div>
                  ) : (
                  <label className="block">
                    <span className={labelClass}>{e.price.worth}</span>
                    <span className={cn(priceInputClass, "mt-1.5")}>
                      <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                      <input
                        inputMode="numeric"
                        value={combo.worthInr ? String(combo.worthInr) : ""}
                        onChange={(event) => {
                          const worth = Number(event.target.value.replace(/\D/g, "").slice(0, 8));
                          const next = { ...combo, worthInr: worth || undefined };
                          if (!worth) delete next.worthInr;
                          setService({ combo: next });
                        }}
                        className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg tabular-nums text-fg focus:outline-none"
                      />
                    </span>
                    <span className="mt-1.5 block text-xs text-muted">{e.price.worthHint}</span>
                  </label>
                  )}
                  <label className="block">
                    <span className={labelClass}>{e.price.price}</span>
                    <span className={cn(priceInputClass, "mt-1.5")}>
                      <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                      <input
                        inputMode="numeric"
                        value={service.priceInr ? String(service.priceInr) : ""}
                        onChange={(event) => setService({ priceInr: Number(event.target.value.replace(/\D/g, "").slice(0, 7)) })}
                        aria-invalid={(tried && !priceOk) || undefined}
                        className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none"
                      />
                    </span>
                    <span className="mt-1.5 block text-xs text-muted">{e.price.priceHint}</span>
                  </label>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">{e.price.quick}</span>
                  {QUICK_PERCENTS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      disabled={!worthInr}
                      title={worthInr ? undefined : e.price.needWorth}
                      onClick={() => worthInr && setService({ priceInr: priceAtDiscount(worthInr, value) })}
                      className={cn(
                        "h-9 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40",
                        percent === value ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                      )}
                    >
                      {fillTemplate(e.price.percentOff, { percent: value })}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={service.priceInr < 100}
                    onClick={() => setService({ priceInr: endIn99(service.priceInr) })}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-accent-ink/50 px-3 text-sm font-medium text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                  >
                    <Wand2 className="size-3.5" aria-hidden />
                    {e.price.round}
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-sm">
                  {percent > 0 ? (
                    <span className="rounded-full bg-emerald-600/15 px-3 py-1 font-semibold text-emerald-800 dark:text-emerald-200">{fillTemplate(e.price.saves, { percent })}</span>
                  ) : null}
                  {priceOk ? (
                    <span className="rounded-full bg-subtle px-3 py-1 text-muted">
                      {fillTemplate(e.price.perConsultation, { amount: formatInr(Math.round(service.priceInr / combo.consultations), "en") })}
                    </span>
                  ) : null}
                </div>
                {worthInr && priceOk && percent === 0 ? <p className="mt-3 text-xs text-accent-ink">{e.price.worthLow}</p> : null}
                {problem(!priceOk, e.price.priceHint)}
              </Panel>

              <Panel title={e.length.title} text={e.length.text}>
                <ChoiceChips
                  label={e.length.title}
                  value={otherLength ? -1 : service.durationMinutes}
                  choices={[...LENGTHS.map((value) => ({ value, label: fillTemplate(e.length.minutes, { count: value }) })), { value: -1, label: e.length.other }]}
                  onChange={(value) => {
                    setOtherLength(value === -1);
                    if (value !== -1) setService({ durationMinutes: value });
                  }}
                />
                {otherLength ? (
                  <input
                    inputMode="numeric"
                    aria-label={e.length.title}
                    value={service.durationMinutes ? String(service.durationMinutes) : ""}
                    onChange={(event) => setService({ durationMinutes: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) })}
                    aria-invalid={!lengthOk || undefined}
                    className={cn(fieldClass, "w-32")}
                  />
                ) : null}
                {!lengthOk ? <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{fillTemplate(e.length.hint, { min: SERVICE_LIMITS.minMinutes, max: SERVICE_LIMITS.maxMinutes })}</p> : null}
                {stretches && lengthOk ? <WeekFit stretches={stretches} minutes={service.durationMinutes} labels={e.length} /> : null}
                {/* Free Google Meet ends calls with 3 or more people at an hour. */}
                {service.durationMinutes > 60 ? (
                  <p className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-100">
                    <Video className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {e.length.meetLimit}
                  </p>
                ) : null}
              </Panel>

              <Panel title={e.form.title} text={e.form.text}>
                <FormBuilder form={combo.form} onChange={(form) => setCombo({ form })} language={language} labels={e.form} showProblems={tried} />
              </Panel>
            </>
          ) : (
            <p className="rounded-3xl border border-border bg-surface px-5 py-4 text-sm text-muted">{e.teamNote}</p>
          )}

          <Panel title={e.words.title} text={e.words.text}>
            {text === null ? (
              <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-center">
                <p className="text-sm text-muted">{fillTemplate(e.words.missing, { language: content.booking.languages[language] })}</p>
                <Button variant="secondary" className="mt-3" onClick={() => setDraft({ ...draft, texts: { ...texts, [language]: structuredClone(texts.en ?? emptyComboText()) } })}>
                  <Copy className="size-4" aria-hidden />
                  {e.words.copyEnglish}
                </Button>
              </div>
            ) : (
              <div lang={language} className="space-y-5">
                {tried && !languageOk(language) ? (
                  <p role="alert" className="rounded-2xl bg-rose-600/[0.07] px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
                    {e.words.required}
                  </p>
                ) : null}
                <label className="block">
                  <span className={labelClass}>{e.words.name}</span>
                  <SmartText single value={text.name} onChange={(name) => setText({ name })} language={language} maxLength={80} aria-invalid={(tried && !text.name.trim()) || undefined} className={fieldClass} />
                </label>
                <label className="block">
                  <span className="flex items-end justify-between gap-3">
                    <span className={labelClass}>{e.words.summary}</span>
                    <span className={cn("text-xs tabular-nums", text.summary.length > 200 ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{text.summary.length}/200</span>
                  </span>
                  <SmartText
                    value={text.summary}
                    onChange={(summary) => setText({ summary })}
                    language={language}
                    rows={3}
                    aria-invalid={(tried && (!text.summary.trim() || text.summary.length > 200)) || undefined}
                    className={cn(fieldClass, "resize-y leading-relaxed")}
                  />
                  <span className="mt-1.5 block text-xs text-muted">{e.words.summaryHint}</span>
                </label>
                <div>
                  <ListEditor
                    label={e.words.includes}
                    items={text.includes}
                    onChange={(includes) => setText({ includes })}
                    itemLabel={e.words.item}
                    addLabel={e.words.addItem}
                    labels={{ remove: e.form.remove, moveUp: e.form.moveUp, moveDown: e.form.moveDown }}
                    invalid={tried}
                    language={language}
                  />
                  <p className="mt-1.5 text-xs text-muted">{e.words.includesHint}</p>
                </div>
                {isOwner ? (
                  <label className="block">
                    <span className="flex items-end justify-between gap-3">
                      <span className={labelClass}>{e.words.ribbon}</span>
                      <span className="text-xs tabular-nums text-muted">
                        {(combo.ribbon?.[language] ?? "").length}/{COMBO_LIMITS.ribbon}
                      </span>
                    </span>
                    <input
                      value={combo.ribbon?.[language] ?? ""}
                      onChange={(event) => setRibbon(event.target.value)}
                      placeholder={language === "en" ? "" : combo.ribbon?.en}
                      maxLength={COMBO_LIMITS.ribbon}
                      className={fieldClass}
                    />
                    <span className="mt-1.5 block text-xs text-muted">{e.words.ribbonHint}</span>
                  </label>
                ) : null}
              </div>
            )}
          </Panel>

          {isOwner ? (
            <Panel title={e.look.title}>
              <div className="space-y-6">
                {isNew ? (
                  <label className="block">
                    <span className={labelClass}>{e.look.slug}</span>
                    <span className={cn(priceInputClass, "mt-1.5")}>
                      <span className="shrink-0 pl-4 text-sm text-muted">/book/</span>
                      <input
                        value={service.slug}
                        onChange={(event) => setDraft({ ...draft, slugEdited: true, service: { ...service, slug: event.target.value.toLowerCase() } })}
                        aria-invalid={(tried && Boolean(slugProblem)) || undefined}
                        className="h-12 min-w-0 flex-1 bg-transparent pr-4 text-base text-fg focus:outline-none"
                      />
                    </span>
                    <span className={cn("mt-1.5 block text-xs", tried && slugProblem ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{tried && slugProblem ? slugProblem : e.look.slugHint}</span>
                  </label>
                ) : null}
                <div>
                  <p className={labelClass}>{e.look.categories}</p>
                  <p className="text-xs text-muted">{e.look.categoriesHint}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {serviceCategories.map((category) => {
                      const on = service.categories.includes(category);
                      return (
                        <button
                          key={category}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleCategory(category)}
                          className={cn(
                            "inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            on ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                          )}
                        >
                          {english.categories[category]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <p className={labelClass}>{e.look.icon}</p>
                  <div role="radiogroup" aria-label={e.look.icon} className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-9">
                    {serviceIcons.map((icon) => (
                      <label
                        key={icon}
                        className={cn(
                          "grid aspect-square cursor-pointer place-items-center rounded-2xl border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                          service.icon === icon ? "border-primary bg-brand-indigo text-brand-gold" : "border-border bg-bg text-accent-ink hover:border-accent-ink/50",
                        )}
                      >
                        <input type="radio" name="icon" className="sr-only" checked={service.icon === icon} onChange={() => setService({ icon })} aria-label={icon} />
                        <ServiceIcon name={icon} className="size-6" />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg px-4 py-3">
                    <span>
                      <span className="block text-sm font-medium text-fg">{e.look.shown}</span>
                      <span className="block text-xs text-muted">{e.look.shownHint}</span>
                    </span>
                    <Switch checked={!service.hidden} onChange={(on) => setService({ hidden: !on })} label={e.look.shown} />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg px-4 py-3">
                    <span>
                      <span className="block text-sm font-medium text-fg">{e.look.featured}</span>
                      <span className="block text-xs text-muted">{e.look.featuredHint}</span>
                    </span>
                    <Switch checked={Boolean(service.featured)} onChange={(on) => setService({ featured: on })} label={e.look.featured} />
                  </label>
                </div>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-6 lg:sticky lg:top-8">
          <Panel
            title={e.preview.title}
            text={e.preview.text}
            actions={<Segmented label={e.preview.title} value={tab} onChange={setTab} options={[{ value: "card", label: e.preview.card }, { value: "form", label: e.preview.form }]} />}
          >
            {/* A phone, so it reads as the client sees it. */}
            <div className="mx-auto max-w-[24rem] rounded-[2.5rem] border-[10px] border-fg/85 bg-bg p-3 shadow-[0_30px_80px_-40px_rgb(var(--c-primary)/0.6)]">
              <div aria-hidden className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-fg/20" />
              <div lang={language} className={cn("max-h-[34rem] overflow-y-auto overscroll-contain px-1 pb-2 pt-3 transition-opacity", service.hidden && "opacity-60")}>
                {tab === "card" ? (
                  <div onClickCapture={stopLinks}>
                    <ConsultationCard card={card} labels={preview.card} locale={language} sale={null} />
                  </div>
                ) : combo.form.length > 0 ? (
                  <div className="space-y-4">
                    <p className="text-sm text-muted">{preview.formHint}</p>
                    <ComboFields form={combo.form} value={tryAnswers} onChange={setTryAnswers} labels={preview.fields} locale={language} />
                    <button type="button" onClick={() => setTryAnswers({})} className="text-xs font-semibold text-accent-ink hover:underline">
                      {e.preview.clear}
                    </button>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-muted">{e.form.empty}</p>
                )}
              </div>
            </div>
          </Panel>

          {isOwner ? (
            <Panel title={e.ready.title}>
              <ul className="space-y-2">
                {ready.map((item) => (
                  <li key={item.label} className="flex items-center gap-2.5 text-sm">
                    <ReadyMark ok={item.ok} />
                    <span className={item.ok ? "text-fg" : "text-muted"}>{item.label}</span>
                  </li>
                ))}
                <li className="flex items-center gap-2.5 text-sm">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-bold", translated === 2 ? "bg-emerald-600 text-white" : "bg-subtle text-muted ring-1 ring-border")}>
                    {translated}/2
                  </span>
                  <span className="text-muted">{e.ready.languages}</span>
                </li>
              </ul>
              {ready.every((item) => item.ok) ? (
                <p className="mt-3 rounded-2xl bg-emerald-600/10 px-3 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-200">{e.ready.all}</p>
              ) : null}
            </Panel>
          ) : null}

          {!isNew && isOwner ? (
            <Panel title={e.share.title} text={e.share.text}>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareLink);
                      toast({ text: e.share.copied });
                    } catch {
                      toast({ text: content.common.error, tone: "error" });
                    }
                  }}
                >
                  <Link2 className="size-4" aria-hidden />
                  {e.share.copy}
                </Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-whatsapp px-5 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {e.share.whatsapp}
                </a>
                <Link href={`/dashboard/combo/?new=1&from=${saved.service.slug}`} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10">
                  <CopyPlus className="size-4" aria-hidden />
                  {e.share.duplicate}
                </Link>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
      <SaveBar open={dirty} saving={saving} canSave onSave={save} onDiscard={() => (isNew ? setStarted(false) : setDraft(saved))} labels={content.common} />
    </div>
  );
}

function ReadyMark({ ok }: { ok: boolean }): ReactNode {
  return (
    <span className={cn("grid size-6 shrink-0 place-items-center rounded-full transition-colors duration-300", ok ? "bg-emerald-600 text-white" : "bg-subtle text-muted ring-1 ring-border")}>
      {ok ? <Check className="size-3.5" aria-hidden /> : <CircleDashed className="size-3.5" aria-hidden />}
    </span>
  );
}

/** Each weekday's longest open stretch as a bar, gold where the sitting fits, and how many days it fits. */
function WeekFit({ stretches, minutes, labels }: { stretches: DayStretch[]; minutes: number; labels: { week: string; fitsAll: string; fits: string; fitsNone: string; closed: string } }) {
  const longest = Math.max(minutes, ...stretches.map((day) => day.longest));
  const { open, fits } = fitsHours(stretches, minutes);
  return (
    <div className="mt-5 rounded-2xl border border-border bg-bg p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{labels.week}</p>
      <ul className="mt-3 space-y-1.5">
        {stretches.map((day) => {
          const ok = day.longest > 0 && day.longest >= minutes;
          return (
            <li key={day.weekday} className="flex items-center gap-3 text-xs">
              <span className="w-9 shrink-0 text-muted">{weekdayName(day.weekday, "short")}</span>
              <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-subtle">
                {day.longest > 0 ? (
                  <m.span
                    className={cn("absolute inset-y-0 left-0 rounded-full", ok ? "bg-accent" : "bg-muted/40")}
                    initial={false}
                    animate={{ width: `${(day.longest / longest) * 100}%` }}
                    transition={{ type: "spring", stiffness: 200, damping: 30 }}
                  />
                ) : null}
                {/* Where the sitting's length falls. */}
                <m.span aria-hidden className="absolute inset-y-0 w-0.5 bg-primary" initial={false} animate={{ left: `${Math.min(100, (minutes / longest) * 100)}%` }} />
              </span>
              <span className="w-14 shrink-0 text-right tabular-nums text-muted">{day.longest > 0 ? `${Math.floor(day.longest / 60)}h${day.longest % 60 ? ` ${day.longest % 60}m` : ""}` : labels.closed}</span>
            </li>
          );
        })}
      </ul>
      <p className={cn("mt-3 text-sm font-medium", fits === 0 ? "text-rose-700 dark:text-rose-300" : "text-fg")}>
        {fits === 0 ? labels.fitsNone : fits === open ? labels.fitsAll : fillTemplate(labels.fits, { days: fits, open })}
      </p>
    </div>
  );
}

