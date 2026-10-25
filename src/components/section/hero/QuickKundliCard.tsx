"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { BirthFields, completeBirth } from "@/components/common/astro/BirthFields";
import { SavedDetailsBar } from "@/components/common/astro/SavedDetailsBar";
import { SAVED_KEYS, SELF, useSavedDrafts } from "@/components/common/astro/use-saved-drafts";
import { Button } from "@/components/common/Button";
import { Logo } from "@/components/common/logo/Logo";
import { writeBirth } from "@/lib/astro/birth-link";
import { localizedHref } from "@/lib/i18n/paths";
import type { Locale, UiDictionary } from "@/types";
import type { HeroContent } from "./hero.schema";

type QuickKundliCardProps = {
  content: NonNullable<HeroContent["quickKundli"]>;
  labels: UiDictionary["tools"]["form"];
  savedLabels: UiDictionary["tools"]["saved"];
  locale: Locale;
};

/**
 * Frosted card in the hero: date, time and place of birth, then straight to
 * the full Kundli (the details travel in the URL hash, never to a server).
 * Remembers the details on this device, shared with the Kundli and Manglik
 * forms, so a returning visitor finds them filled in.
 */
export function QuickKundliCard({ content, labels, savedLabels, locale }: QuickKundliCardProps) {
  const router = useRouter();
  const saved = useSavedDrafts(SAVED_KEYS.self, SELF);
  const draft = saved.drafts.self;
  const [showErrors, setShowErrors] = useState(false);

  const restore = useEffectEvent(() => saved.restore());
  useEffect(() => {
    const frame = requestAnimationFrame(() => restore());
    return () => cancelAnimationFrame(frame);
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setShowErrors(true);
    const birth = completeBirth(draft);
    if (!birth) return;
    const params = new URLSearchParams();
    writeBirth(params, birth);
    router.push(`${localizedHref(locale, "/kundli/")}#${params.toString()}`);
  };

  return (
    // A thin gold-to-indigo gradient frame around a frosted card.
    <div className="rounded-[2rem] bg-gradient-to-br from-accent/80 via-border/70 to-primary/40 p-px shadow-[0_40px_90px_-40px_rgb(var(--c-primary)/0.6)]">
      <form
        onSubmit={submit}
        className="w-full rounded-[calc(2rem-1px)] bg-surface/90 p-5 text-left backdrop-blur-xl md:p-7"
      >
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo shadow-[0_8px_20px_-8px_rgb(var(--c-primary)/0.7)]">
            <Logo variant="mark" markClassName="text-brand-gold" className="size-7" />
          </span>
          <div>
            <p className="font-display text-xl font-bold tracking-tight text-fg">{content.title}</p>
            {content.text ? <p className="text-sm text-muted">{content.text}</p> : null}
          </div>
        </div>
        {saved.hasDetails ? (
          <SavedDetailsBar
            restored={saved.restored}
            labels={savedLabels}
            onClear={() => {
              saved.clear();
              setShowErrors(false);
            }}
            className="mt-4"
          />
        ) : null}
        <div className="mt-5">
          <BirthFields
            value={draft}
            onChange={(value) => saved.edit("self", value)}
            labels={labels}
            locale={locale}
            showErrors={showErrors}
            withName={false}
            compact
          />
        </div>
        <Button type="submit" size="lg" className="group mt-6 w-full">
          {content.submit}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
          <ShieldCheck className="size-3.5 shrink-0 text-accent-ink" aria-hidden />
          {content.note}
        </p>
      </form>
    </div>
  );
}
