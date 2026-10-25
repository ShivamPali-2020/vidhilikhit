"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import { Button } from "@/components/common/Button";
import { writeBirth } from "@/lib/astro/birth-link";
import { localizedHref } from "@/lib/i18n/paths";
import type { Locale, UiDictionary } from "@/types";
import type { HeroContent } from "./hero.schema";

type QuickKundliCardProps = {
  content: NonNullable<HeroContent["quickKundli"]>;
  labels: UiDictionary["tools"]["form"];
  locale: Locale;
};

/**
 * Glass card in the hero: date, time and place of birth, then straight to the
 * full Kundli (the details travel in the URL hash, never to a server).
 */
export function QuickKundliCard({ content, labels, locale }: QuickKundliCardProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<BirthDraft>(emptyBirth);
  const [showErrors, setShowErrors] = useState(false);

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
    <form
      onSubmit={submit}
      className="w-full rounded-[2rem] border border-border/80 bg-surface/75 p-5 text-left shadow-[0_30px_80px_-40px_rgb(var(--c-primary)/0.5)] backdrop-blur-xl md:p-6"
    >
      <p className="font-display text-2xl font-semibold text-fg">{content.title}</p>
      {content.text ? <p className="mt-1 text-sm text-muted">{content.text}</p> : null}
      <div className="mt-4">
        <BirthFields
          value={draft}
          onChange={setDraft}
          labels={labels}
          showErrors={showErrors}
          withName={false}
          compact
        />
      </div>
      <Button type="submit" className="mt-5 w-full">
        {content.submit}
        <ArrowRight className="size-4" aria-hidden />
      </Button>
      <p className="mt-3 text-center text-xs text-muted">{content.note}</p>
    </form>
  );
}
