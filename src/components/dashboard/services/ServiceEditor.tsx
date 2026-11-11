"use client";

import { ArrowLeft, Copy, ListChecks, RotateCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, type MouseEvent } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { ConsultationCard } from "@/components/section/consultations/ConsultationCard";
import type { ConsultationLabels } from "@/components/section/consultations/types";
import { i18nConfig } from "@/config/i18n.config";
import { bookingAsks, serviceCategories, serviceIcons } from "@/config/services.config";
import { serviceTextSchema } from "@/lib/catalog/schemas";
import { SERVICE_LIMITS, SLUG, type LiveService } from "@/lib/catalog/service-overrides";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { emptyText, isSeeded, SERVICE_KEYS, SERVICES_KEY, servicesDoc, servicesFrom, slugFrom, textKey, textsDoc, textsFrom } from "@/lib/dashboard/services-draft";
import { fillTemplate, formatInr } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ContentDocument, Locale, ServiceCategory, ServiceText } from "@/types";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { ChoiceChips, Panel, Segmented, Switch } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { fieldsOf, sectionsOf } from "@/lib/combos/combo";
import { FormBuilder } from "./FormBuilder";
import { ListEditor } from "./ListEditor";
import { SmartText } from "../writing/SmartText";

/** The website's card labels in one language, for the live preview. */
export type CardPreviewLabels = { card: ConsultationLabels; duration: string };

type Texts = Record<Locale, ServiceText | null>;
type Draft = { service: LiveService; texts: Texts; slugEdited: boolean };
type Documents = Record<string, ContentDocument | undefined>;
type Load = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; documents: Documents; isNew: boolean; saved: Draft };

const LENGTHS = [15, 20, 25, 30, 45, 60, 90] as const;

const NEW_SERVICE: LiveService = {
  slug: "",
  priceInr: 1999,
  durationMinutes: 30,
  categories: ["life"],
  icon: "chart",
  asks: "birth",
  hidden: false,
};

/** Words with spaces trimmed and empty points left out (what gets saved). */
const cleanText = (text: ServiceText): ServiceText => ({
  name: text.name.trim(),
  summary: text.summary.trim(),
  description: text.description.map((item) => item.trim()).filter(Boolean),
  includes: text.includes.map((item) => item.trim()).filter(Boolean),
  keepReady: text.keepReady.map((item) => item.trim()).filter(Boolean),
});

const textOk = (text: ServiceText | null) => text !== null && serviceTextSchema.safeParse(cleanText(text)).success;

/** The editor's state in a fixed shape, to tell real changes from field order. */
const comparable = ({ service, texts }: Draft) =>
  JSON.stringify({
    slug: service.slug,
    priceInr: service.priceInr,
    durationMinutes: service.durationMinutes,
    categories: [...service.categories].sort(),
    icon: service.icon,
    asks: service.asks,
    featured: Boolean(service.featured),
    hidden: service.hidden,
    questions: service.questions ?? [],
    texts: i18nConfig.locales.map((locale) => texts[locale]),
  });
const draftsOf = (documents: Documents, key: string) => documents[key]?.draft ?? {};

/** The editor's state for a consultation from the saved drafts. */
const draftFor = (documents: Documents, slug: string): Draft | null => {
  const service = servicesFrom(draftsOf(documents, SERVICES_KEY)).find((item) => item.slug === slug);
  if (!service) return null;
  const texts = Object.fromEntries(
    i18nConfig.locales.map((locale) => [locale, textsFrom(locale, draftsOf(documents, textKey(locale))).items[slug] ?? null]),
  ) as Texts;
  return { service, texts, slugEdited: true };
};

/**
 * One consultation (`/dashboard/service/?slug=…`, or `?new=1` to add one):
 * its price, length, what the booking form asks for, life areas, picture,
 * featured and shown, and its words in each language, beside a live preview
 * of its card exactly as the website shows it. Saved as drafts with the save
 * bar; live after Publish. Words missing in Hindi or Marathi fall back to
 * English on the site.
 */
export function ServiceEditor({ previews }: { previews: Record<Locale, CardPreviewLabels> }) {
  const { content, isOwner } = useDashboard();
  const e = content.services.editor;
  const toast = useToast();
  const router = useRouter();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const [address, setAddress] = useState<{ slug: string | null; isNew: boolean } | null>(null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [language, setLanguage] = useState<Locale>("en");
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [otherLength, setOtherLength] = useState(false);

  const readAddress = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    setAddress({ slug: params.get("slug"), isNew: params.get("new") === "1" });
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
        // A combo has its own editor.
        if (found?.service.combo) return router.replace(`/dashboard/combo/?slug=${found.service.slug}`);
        if (!found && !address.isNew) return setLoad({ status: "missing" });
        const saved: Draft = found ?? { service: NEW_SERVICE, texts: { en: emptyText(), hi: null, mr: null }, slugEdited: false };
        setLoad({ status: "ready", documents, isNew: !found, saved });
        setDraft(saved);
        setOtherLength(!LENGTHS.includes(saved.service.durationMinutes as (typeof LENGTHS)[number]));
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [address, attempt, router]);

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
  // Adding a consultation writes its price and place in the list: owners only.
  if (isNew && !isOwner) {
    return (
      <div className="space-y-4">
        {back}
        <p className="rounded-3xl border border-border bg-surface p-6 text-center text-muted">{content.services.teamNote}</p>
      </div>
    );
  }
  const { service, texts } = draft;
  const english = textsFrom("en", draftsOf(documents, textKey("en")));
  const others = servicesFrom(draftsOf(documents, SERVICES_KEY)).filter((item) => item.slug !== saved.service.slug);
  const dirty = comparable(draft) !== comparable(saved);

  // What needs fixing before saving.
  const priceOk = Number.isInteger(service.priceInr) && service.priceInr >= SERVICE_LIMITS.minPrice && service.priceInr <= SERVICE_LIMITS.maxPrice;
  const lengthOk = Number.isInteger(service.durationMinutes) && service.durationMinutes >= SERVICE_LIMITS.minMinutes && service.durationMinutes <= SERVICE_LIMITS.maxMinutes;
  const slugProblem = !isNew ? null : !SLUG.test(service.slug) ? e.slugInvalid : others.some((item) => item.slug === service.slug) ? e.slugTaken : null;
  // English is required; Hindi and Marathi too for the consultations the site started with, else optional (English shows).
  const languageOk = (locale: Locale) =>
    locale === "en" || isSeeded(service.slug) ? textOk(texts[locale]) : texts[locale] === null || textOk(texts[locale]);
  // Extra questions need their English words (Hindi and Marathi show English when empty).
  const questions = service.questions ?? [];
  const questionsOk = fieldsOf(questions).every((field) => field.label.en.trim()) && sectionsOf(questions).every((section) => section.title.en.trim());
  const valid = priceOk && lengthOk && questionsOk && service.categories.length > 0 && !slugProblem && i18nConfig.locales.every(languageOk);
  const showProblems = tried;

  const setService = (change: Partial<LiveService>) => setDraft({ ...draft, service: { ...service, ...change } });
  const text = texts[language];
  const setText = (change: Partial<ServiceText>) => {
    const current = text ?? emptyText();
    const next: Texts = { ...texts, [language]: { ...current, ...change } };
    const slug = isNew && !draft.slugEdited && language === "en" && change.name !== undefined ? slugFrom(change.name) : service.slug;
    setDraft({ ...draft, texts: next, service: { ...service, slug } });
  };
  const toggleCategory = (category: ServiceCategory) =>
    setService({
      categories: service.categories.includes(category) ? service.categories.filter((item) => item !== category) : [...service.categories, category],
    });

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
      const nextList = isNew ? [...list, service] : list.map((item) => (item.slug === service.slug ? service : item));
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
      if (isNew) router.replace(`/dashboard/service/?slug=${service.slug}`);
      toast({ text: e.saved, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  // The preview card, in the language being edited (English words where that language has none).
  const shown = text ?? texts.en ?? emptyText();
  const preview = previews[language];
  const cleaned = cleanText(shown);
  const card = {
    slug: service.slug || "new",
    name: cleaned.name || e.newTitle,
    summary: cleaned.summary,
    includes: cleaned.includes,
    icon: service.icon,
    categories: service.categories,
    featured: Boolean(service.featured),
    priceInr: service.priceInr || 0,
    price: formatInr(service.priceInr || 0, language),
    duration: fillTemplate(preview.duration, { minutes: service.durationMinutes || 0 }),
    bookHref: `/book/${service.slug}/`,
    detailHref: `/services/${service.slug}/`,
  };
  // The preview is for looking: its links don't go anywhere.
  const stopLinks = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("a")) event.preventDefault();
  };

  const languageName = (locale: Locale) => i18nConfig.settings[locale].label;
  const title = isNew && !english.items[service.slug] ? cleanText(texts.en ?? emptyText()).name || e.newTitle : (english.items[saved.service.slug]?.name ?? service.slug);

  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-wrap items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold">
          <ServiceIcon name={service.icon} className="size-7" />
        </span>
        <div className="min-w-0">
          <h1 className="break-words font-display text-3xl font-semibold text-fg">{title}</h1>
          <p className="text-sm tabular-nums text-muted">
            {formatInr(service.priceInr || 0, "en")} · {fillTemplate(e.minutes, { count: service.durationMinutes || 0 })}
            {service.hidden ? ` · ${content.services.hidden}` : ""}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {isOwner ? (
            <Panel title={e.booking}>
              <div className="space-y-6">
                {isNew ? (
                  <label className="block">
                    <span className={labelClass}>{e.slug}</span>
                    <span className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40">
                      <span className="shrink-0 pl-4 text-sm text-muted">/services/</span>
                      <input
                        value={service.slug}
                        onChange={(event) => setDraft({ ...draft, slugEdited: true, service: { ...service, slug: event.target.value.toLowerCase() } })}
                        aria-invalid={(showProblems && Boolean(slugProblem)) || undefined}
                        className="h-12 min-w-0 flex-1 bg-transparent pr-4 text-base text-fg focus:outline-none"
                      />
                    </span>
                    <span className={cn("mt-1.5 block text-xs", showProblems && slugProblem ? "text-rose-700 dark:text-rose-300" : "text-muted")}>
                      {showProblems && slugProblem ? slugProblem : e.slugHint}
                    </span>
                  </label>
                ) : null}

                <div className="grid gap-5 sm:grid-cols-[12rem_minmax(0,1fr)]">
                  <label className="block">
                    <span className={labelClass}>{e.price}</span>
                    <span className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-border bg-bg focus-within:border-accent-ink focus-within:ring-2 focus-within:ring-accent/40">
                      <span className="shrink-0 pl-4 text-lg text-muted">₹</span>
                      <input
                        inputMode="numeric"
                        value={service.priceInr ? String(service.priceInr) : ""}
                        onChange={(event) => setService({ priceInr: Number(event.target.value.replace(/\D/g, "").slice(0, 7)) })}
                        aria-invalid={(showProblems && !priceOk) || undefined}
                        className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg font-semibold tabular-nums text-fg focus:outline-none"
                      />
                    </span>
                    <span className="mt-1.5 block text-xs text-muted">{e.priceHint}</span>
                  </label>
                  <div>
                    <p className={labelClass}>{e.length}</p>
                    <ChoiceChips
                      className="mt-1.5"
                      label={e.length}
                      value={otherLength ? -1 : service.durationMinutes}
                      choices={[...LENGTHS.map((value) => ({ value, label: fillTemplate(e.minutes, { count: value }) })), { value: -1, label: e.otherLength }]}
                      onChange={(value) => {
                        setOtherLength(value === -1);
                        if (value !== -1) setService({ durationMinutes: value });
                      }}
                    />
                    {otherLength ? (
                      <input
                        inputMode="numeric"
                        aria-label={e.length}
                        value={service.durationMinutes ? String(service.durationMinutes) : ""}
                        onChange={(event) => setService({ durationMinutes: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) })}
                        aria-invalid={!lengthOk || undefined}
                        className={cn(fieldClass, "w-32")}
                      />
                    ) : null}
                    {!lengthOk ? (
                      <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">
                        {fillTemplate(e.lengthHint, { min: SERVICE_LIMITS.minMinutes, max: SERVICE_LIMITS.maxMinutes })}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <p className={labelClass}>{e.asks}</p>
                  <div role="radiogroup" aria-label={e.asks} className="mt-2 grid gap-2 sm:grid-cols-2">
                    {bookingAsks.map((asks) => (
                      <label
                        key={asks}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                          service.asks === asks ? "border-primary bg-primary/[0.06] text-fg" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                        )}
                      >
                        <input type="radio" name="asks" className="sr-only" checked={service.asks === asks} onChange={() => setService({ asks })} />
                        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", service.asks === asks ? "border-primary" : "border-border")}>
                          {service.asks === asks ? <span className="size-2.5 rounded-full bg-primary" /> : null}
                        </span>
                        {e.asksOptions[asks]}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <p className={labelClass}>{e.categories}</p>
                  <p className="text-xs text-muted">{e.categoriesHint}</p>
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
                  {showProblems && service.categories.length === 0 ? <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{e.categoriesHint}</p> : null}
                </div>

                <div>
                  <p className={labelClass}>{e.icon}</p>
                  <div role="radiogroup" aria-label={e.icon} className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-9">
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
                      <span className="block text-sm font-medium text-fg">{e.shown}</span>
                      <span className="block text-xs text-muted">{e.shownHint}</span>
                    </span>
                    <Switch checked={!service.hidden} onChange={(on) => setService({ hidden: !on })} label={e.shown} />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg px-4 py-3">
                    <span>
                      <span className="block text-sm font-medium text-fg">{e.featured}</span>
                      <span className="block text-xs text-muted">{e.featuredHint}</span>
                    </span>
                    <Switch checked={Boolean(service.featured)} onChange={(on) => setService({ featured: on })} label={e.featured} />
                  </label>
                </div>
              </div>
            </Panel>
          ) : null}
          {isOwner ? (
            <Panel title={e.extra.title} text={e.extra.text}>
              <div className="space-y-4">
                <p className="flex items-start gap-2 rounded-2xl bg-subtle px-4 py-3 text-sm text-muted">
                  <ListChecks className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                  {fillTemplate(e.extra.after, { form: e.asksOptions[service.asks] })}
                </p>
                <FormBuilder
                  form={service.questions ?? []}
                  onChange={(questions) => setService({ questions })}
                  language={language}
                  labels={{ ...content.services.combo.form, empty: e.extra.empty }}
                  showProblems={showProblems}
                />
              </div>
            </Panel>
          ) : (
            // Price, length, form, life areas, picture and flags are the owners' (team members edit the words).
            <p className="rounded-3xl border border-border bg-surface px-5 py-4 text-sm text-muted">{content.services.teamNote}</p>
          )}

          <Panel
            title={e.words}
            text={e.wordsText}
            actions={
              <Segmented
                label={e.words}
                value={language}
                onChange={setLanguage}
                options={i18nConfig.locales.map((locale) => ({ value: locale, label: `${languageName(locale)}${showProblems && !languageOk(locale) ? " •" : ""}` }))}
              />
            }
          >
            {text === null ? (
              <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-center">
                <p className="text-sm text-muted">{fillTemplate(e.missing, { language: content.booking.languages[language] })}</p>
                <Button variant="secondary" className="mt-3" onClick={() => setDraft({ ...draft, texts: { ...texts, [language]: structuredClone(texts.en ?? emptyText()) } })}>
                  <Copy className="size-4" aria-hidden />
                  {e.copyEnglish}
                </Button>
              </div>
            ) : (
              <div lang={language} className="space-y-5">
                {showProblems && !languageOk(language) ? (
                  <p role="alert" className="rounded-2xl bg-rose-600/[0.07] px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
                    {e.required}
                  </p>
                ) : null}
                <label className="block">
                  <span className={labelClass}>{e.name}</span>
                  <SmartText single value={text.name} onChange={(name) => setText({ name })} language={language} maxLength={80} aria-invalid={(showProblems && !text.name.trim()) || undefined} className={fieldClass} />
                </label>
                <label className="block">
                  <span className="flex items-end justify-between gap-3">
                    <span className={labelClass}>{e.summary}</span>
                    <span className={cn("text-xs tabular-nums", text.summary.length > 200 ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{text.summary.length}/200</span>
                  </span>
                  <SmartText
                    value={text.summary}
                    onChange={(summary) => setText({ summary })}
                    language={language}
                    rows={3}
                    aria-invalid={(showProblems && (!text.summary.trim() || text.summary.length > 200)) || undefined}
                    className={cn(fieldClass, "resize-y leading-relaxed")}
                  />
                  <span className="mt-1.5 block text-xs text-muted">{e.summaryHint}</span>
                </label>
                <ListEditor
                  label={e.description}
                  items={text.description}
                  onChange={(description) => setText({ description })}
                  itemLabel={e.paragraph}
                  addLabel={e.addParagraph}
                  labels={e}
                  multiline
                  invalid={showProblems}
                  language={language}
                />
                <ListEditor label={e.includes} items={text.includes} onChange={(includes) => setText({ includes })} itemLabel={e.item} addLabel={e.addItem} labels={e} invalid={showProblems} language={language} />
                <ListEditor label={e.keepReady} items={text.keepReady} onChange={(keepReady) => setText({ keepReady })} itemLabel={e.item} addLabel={e.addItem} labels={e} invalid={showProblems} language={language} />
              </div>
            )}
          </Panel>
        </div>

        <div className="lg:sticky lg:top-8">
          <Panel title={e.preview} text={e.previewText}>
            <div lang={language} onClickCapture={stopLinks} className={cn("pt-3 transition-opacity", service.hidden && "opacity-50")}>
              {/* The price being edited, without any sale running now. */}
              <ConsultationCard card={card} labels={preview.card} locale={language} sale={null} />
            </div>
          </Panel>
        </div>
      </div>
      <SaveBar open={dirty} saving={saving} canSave onSave={save} onDiscard={() => setDraft(saved)} labels={content.common} />
    </div>
  );
}
