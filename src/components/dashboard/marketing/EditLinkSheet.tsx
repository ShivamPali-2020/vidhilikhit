"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { getPublicEnv } from "@/config/env";
import { LINK_TOOLS } from "@/config/marketing.config";
import { cleanWord } from "@/lib/insights/visits";
import { isLinkInUse, updateLink } from "@/lib/dashboard/marketing-links-data";
import { pageKindOf, pagePath } from "@/lib/marketing/cards";
import { linkUrl } from "@/lib/marketing/links";
import type { LinkFields, MarketingLink } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toaster";
import { CodePicker, fieldClass, LinkPreview, OccasionField, type PageChoice, PagePicker } from "./LinkFormParts";

type Words = DashboardContent["marketing"];

/**
 * Edit a link: its name and occasion any time. Where it opens, its language
 * and offer code only while it has no visits, so a posted link or printed QR
 * never changes under anyone (the database refuses too: `link_in_use`). Once
 * it has visits the occasion's word in the link stays as it was.
 */
export function EditLinkSheet({
  link,
  hasVisits,
  words,
  services,
  occasions,
  codes,
  onSaved,
  onClose,
}: {
  link: MarketingLink;
  hasVisits: boolean;
  words: Words;
  services: readonly { slug: string; name: string }[];
  occasions: readonly string[];
  codes: readonly string[];
  onSaved: (link: MarketingLink) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const started = pageKindOf(link.page);
  const [name, setName] = useState(link.name);
  const [occasion, setOccasion] = useState(link.occasion ?? "");
  const [page, setPage] = useState<PageChoice>({
    kind: started.kind,
    service: started.service ?? services[0]?.slug ?? null,
    tool: started.tool ?? LINK_TOOLS[0],
    lang: link.lang,
  });
  const [code, setCode] = useState<string | null>(link.offerCode);
  const [locked, setLocked] = useState(hasVisits);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const trimmed = occasion.trim() || null;
  const changes: Partial<LinkFields> = locked
    ? { name, occasion: trimmed }
    : { name, occasion: trimmed, campaign: trimmed ? cleanWord(trimmed) : null, page: pagePath(page.kind, page.service, page.tool), lang: page.lang, offerCode: code };
  const preview = linkUrl({ ...link, ...changes }, getPublicEnv().siteUrl);

  const save = async () => {
    if (!name.trim()) {
      setProblem(words.errors.name);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const saved = await updateLink(link.id, changes);
      toast({ text: words.edit.saved });
      onSaved(saved);
      onClose();
    } catch (error) {
      if (isLinkInUse(error)) {
        // Visits came in while the sheet was open: lock where it opens and say so.
        setLocked(true);
        setProblem(words.errors.inUse);
      } else setProblem(words.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet title={words.edit.title} closeLabel={words.sheet.close} onClose={onClose} wide>
      <div className="space-y-5">
        <label className="block text-sm font-medium text-fg">
          {words.sheet.name.name}
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} className={fieldClass} />
        </label>
        <OccasionField words={words} value={occasion} onChange={setOccasion} occasions={occasions} />
        {locked ? (
          <p className="flex items-start gap-2 rounded-2xl bg-subtle px-4 py-3 text-sm text-muted">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            {words.edit.locked}
          </p>
        ) : (
          <>
            <div>
              <h3 className="mb-3 font-display text-base font-semibold text-fg">{words.sheet.page.title}</h3>
              <PagePicker words={words} services={services} value={page} onChange={setPage} />
            </div>
            <CodePicker words={words} value={code} onChange={setCode} codes={codes} />
          </>
        )}
        <LinkPreview label={words.sheet.name.preview} url={preview} />
        {problem ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {problem}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-on-primary transition hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50"
          >
            {saving ? words.edit.saving : words.edit.save}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
