"use client";

import { ArrowLeft, ArrowRight, Check, Lightbulb, Zap } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { getPublicEnv } from "@/config/env";
import { LINK_PLACES, LINK_TOOLS, STARTER_LINKS } from "@/config/marketing.config";
import { createLink, isLinkInUse } from "@/lib/dashboard/marketing-links-data";
import { fillTemplate } from "@/lib/format";
import { fieldsFor, pagePath, placeOf, suggestedName } from "@/lib/marketing/cards";
import { linkUrl } from "@/lib/marketing/links";
import { cn } from "@/lib/utils/cn";
import type { LinkFields, LinkPlaceKey, MarketingLink } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Sheet } from "../ui/Sheet";
import { CodePicker, fieldClass, LinkPreview, OccasionField, type PageChoice, PagePicker } from "./LinkFormParts";
import { LinkActions } from "./parts";
import { PlatformMark } from "./platforms";
import { QrPicture, useBrandedQr } from "./QrSheet";

type Words = DashboardContent["marketing"];
type Step = 0 | 1 | 2;

/** The finished link: its branded QR, the address, Copy / QR / Share, and where to paste it. */
function Ready({ link, words, onDone, onAnother }: { link: MarketingLink; words: Words; onDone: () => void; onAnother: () => void }) {
  const url = linkUrl(link, getPublicEnv().siteUrl);
  const svg = useBrandedQr(url);
  const w = words.sheet.ready;
  return (
    <div className="text-center">
      <m.span
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 16 }}
        className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-600 text-white shadow-lg"
      >
        <Check className="size-7" aria-hidden />
      </m.span>
      <p className="mt-3 font-display text-2xl font-semibold text-fg">{w.title}</p>
      <p className="mt-1 text-sm text-muted">{w.text}</p>
      <QrPicture svg={svg} label={link.name} className="mx-auto mt-5 w-48" />
      <p className="mx-auto mt-3 max-w-md break-all rounded-2xl bg-subtle px-3 py-2 text-left font-mono text-xs text-fg">{url}</p>
      <div className="mt-4 flex justify-center">
        <LinkActions name={link.name} url={url} words={words} />
      </div>
      <div className="mt-5 flex items-start gap-2 rounded-2xl bg-accent/10 px-4 py-3 text-left text-sm text-accent-ink">
        <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          <span className="font-semibold">{w.tipTitle}: </span>
          {words.places[placeOf(link.place).key].tip}
        </p>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onAnother} className="h-11 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-fg transition hover:border-accent-ink/50">
          {w.another}
        </button>
        <button type="button" onClick={onDone} className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-on-primary transition hover:-translate-y-0.5">
          {w.done}
        </button>
      </div>
    </div>
  );
}

/**
 * New link in three guided steps (where it's posted → which page opens →
 * its name, occasion and offer code, with the finished link shown live), then
 * a Ready! screen with its QR, Copy, Share and where to paste it. Starter
 * links make one in a tap. `onMade` tells the page a link was saved.
 */
export function NewLinkSheet({
  words,
  services,
  occasions,
  codes,
  onMade,
  onClose,
}: {
  words: Words;
  services: readonly { slug: string; name: string }[];
  occasions: readonly string[];
  codes: readonly string[];
  onMade: (link: MarketingLink) => void;
  onClose: () => void;
}) {
  const w = words.sheet;
  const firstPage: PageChoice = { kind: "home", service: services[0]?.slug ?? null, tool: LINK_TOOLS[0], lang: "en" };
  const [step, setStep] = useState<Step>(0);
  const [place, setPlace] = useState<LinkPlaceKey | null>(null);
  const [otherSource, setOtherSource] = useState("");
  const [page, setPage] = useState<PageChoice>(firstPage);
  const [name, setName] = useState<string | null>(null);
  const [occasion, setOccasion] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<MarketingLink | null>(null);

  // The name follows the place and occasion until they type their own.
  const shownName = name ?? (place ? suggestedName(words.places[place].name, occasion) : "");
  const chosen: LinkFields | null = place
    ? fieldsFor({ place, otherSource, page: pagePath(page.kind, page.service, page.tool), lang: page.lang, name: shownName, occasion, offerCode: code })
    : null;

  const save = async (fields: LinkFields) => {
    setSaving(true);
    setProblem(null);
    try {
      const link = await createLink(fields);
      setMade(link);
      onMade(link);
    } catch (error) {
      setProblem(isLinkInUse(error) ? words.errors.inUse : words.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const choose = (key: LinkPlaceKey) => {
    setPlace(key);
    setProblem(null);
    if (key !== "other") setStep(1);
  };

  const submit = () => {
    if (!chosen) return;
    if (!chosen.name) setProblem(words.errors.name);
    else void save(chosen);
  };

  const restart = () => {
    setMade(null);
    setStep(0);
    setPlace(null);
    setOtherSource("");
    setPage(firstPage);
    setName(null);
    setOccasion("");
    setCode(null);
  };

  if (made) {
    return (
      <Sheet title={w.title} closeLabel={w.close} onClose={onClose} wide>
        <Ready link={made} words={words} onDone={onClose} onAnother={restart} />
      </Sheet>
    );
  }

  const dots = (
    <div className="mb-2 flex items-center gap-2" aria-label={fillTemplate(w.stepOf, { step: step + 1, count: 3 })}>
      {w.steps.map((label, index) => (
        <span key={label} className="flex items-center gap-1.5 text-xs font-semibold">
          <span className={cn("h-2 rounded-full transition-all duration-500", index === step ? "w-6 bg-accent" : index < step ? "w-2 bg-primary" : "w-2 bg-border")} />
          <span className={cn("hidden sm:inline", index === step ? "text-fg" : "text-muted")}>{label}</span>
        </span>
      ))}
    </div>
  );
  const next = (onNext: () => void) => (
    <button
      type="button"
      disabled={saving}
      onClick={onNext}
      className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-on-primary transition hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50"
    >
      {step === 2 ? (saving ? w.creating : w.create) : w.next}
      {step === 2 ? null : <ArrowRight className="size-4" aria-hidden />}
    </button>
  );
  const back = (
    <button
      type="button"
      onClick={() => setStep((current) => (current > 0 ? ((current - 1) as Step) : current))}
      className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted transition hover:bg-subtle hover:text-fg"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {w.back}
    </button>
  );
  const problemLine = problem ? (
    <p role="alert" className="text-sm text-red-700 dark:text-red-300">
      {problem}
    </p>
  ) : null;

  return (
    <Sheet title={w.title} head={dots} closeLabel={w.close} onClose={onClose} wide>
      <AnimatePresence mode="wait" initial={false}>
        <m.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.28, ease: EASE_OUT_SOFT }}>
          {step === 0 ? (
            <div className="space-y-5">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  <Zap className="size-3.5 text-accent-ink" aria-hidden />
                  {w.starters}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {STARTER_LINKS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      disabled={saving}
                      onClick={() => void save(fieldsFor({ place: key, page: "/", lang: "en", name: words.places[key].name }))}
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface pl-1.5 pr-3.5 text-sm font-medium text-fg transition hover:-translate-y-0.5 hover:border-accent-ink/50 disabled:opacity-50"
                    >
                      <PlatformMark platform={placeOf(key).platform} size="sm" />
                      {words.places[key].label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-fg">{w.where.title}</h3>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {LINK_PLACES.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={place === item.key}
                      onClick={() => choose(item.key)}
                      className={cn(
                        "flex flex-col items-start gap-2.5 rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        place === item.key ? "border-primary bg-primary/5 shadow-md" : "border-border bg-surface hover:border-accent-ink/50",
                      )}
                    >
                      <PlatformMark platform={item.platform} />
                      <span>
                        <span className="block text-sm font-semibold text-fg">{words.places[item.key].label}</span>
                        <span className="block text-xs text-muted">{words.places[item.key].hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              {place === "other" ? (
                <label className="block text-sm font-medium text-fg">
                  {w.where.otherLabel}
                  <input autoFocus value={otherSource} onChange={(event) => setOtherSource(event.target.value)} placeholder={w.where.otherHint} maxLength={40} className={fieldClass} />
                </label>
              ) : null}
              {problemLine}
              {place === "other" ? <div className="flex justify-end">{next(() => (otherSource.trim() ? setStep(1) : setProblem(words.errors.other)))}</div> : null}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-5">
              <h3 className="font-display text-lg font-semibold text-fg">{w.page.title}</h3>
              <PagePicker words={words} services={services} value={page} onChange={setPage} />
              <div className="flex items-center justify-between">
                {back}
                {next(() => setStep(2))}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-5">
              <h3 className="font-display text-lg font-semibold text-fg">{w.name.title}</h3>
              <label className="block text-sm font-medium text-fg">
                {w.name.name}
                <input value={shownName} onChange={(event) => setName(event.target.value)} maxLength={80} className={fieldClass} />
                <span className="mt-1 block text-xs font-normal text-muted">{w.name.nameHint}</span>
              </label>
              <OccasionField words={words} value={occasion} onChange={setOccasion} occasions={occasions} />
              <CodePicker words={words} value={code} onChange={setCode} codes={codes} />
              {chosen ? <LinkPreview label={w.name.preview} url={linkUrl({ ...chosen, id: "ID" }, getPublicEnv().siteUrl).replace("utm_id=ID", "utm_id=…")} /> : null}
              {problemLine}
              <div className="flex items-center justify-between">
                {back}
                {next(submit)}
              </div>
            </div>
          ) : null}
        </m.div>
      </AnimatePresence>
    </Sheet>
  );
}
