"use client";

import { Gift, Megaphone, Newspaper, PenLine, Sparkles, type LucideIcon } from "lucide-react";
import { m } from "motion/react";
import { getPublicEnv } from "@/config/env";
import { fillTemplate } from "@/lib/format";
import type { CampaignKind } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Panel } from "../ui/controls";

type Labels = DashboardContent["campaigns"]["editor"];
type Template = Labels["templates"][number];

const ICONS: Record<CampaignKind, LucideIcon> = { greeting: Sparkles, offer: Gift, newsletter: Newspaper, blog: PenLine, update: Megaphone };

/**
 * Starting points for a new campaign (shown while it's empty): each fills in
 * the kind, the subject and the email (headings, an offer card, a button)
 * for the owner to make their own; or start blank.
 */
export function CampaignTemplates({ labels: e, onPick, onBlank }: { labels: Labels; onPick: (template: Pick<Template, "kind" | "subject" | "body">) => void; onBlank: () => void }) {
  const site = getPublicEnv().siteUrl;
  return (
    <Panel title={e.templatesTitle} text={e.templatesText}>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {e.templates.map((template, index) => {
          const Icon = ICONS[template.kind];
          return (
            <m.li key={template.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
              <button
                type="button"
                // "{site}" becomes the website; "{name}" and "{lang}" stay for each client.
                onClick={() => onPick({ kind: template.kind, subject: template.subject, body: fillTemplate(template.body, { site }) })}
                className="group flex h-full w-full gap-3 rounded-2xl border border-border bg-bg p-4 text-left transition-all hover:-translate-y-0.5 hover:border-accent-ink/50 hover:shadow-[0_14px_30px_-20px_rgb(var(--c-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-ink transition-transform group-hover:scale-105">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-fg">{template.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">{template.text}</span>
                </span>
              </button>
            </m.li>
          );
        })}
      </ul>
      <button type="button" onClick={onBlank} className="mt-3 text-sm font-semibold text-accent-ink hover:underline">
        {e.blank}
      </button>
    </Panel>
  );
}
