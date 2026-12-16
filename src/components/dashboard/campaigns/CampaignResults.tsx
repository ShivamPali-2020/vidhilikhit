"use client";

import { ArrowRight, MousePointerClick } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadLinkStory } from "@/lib/dashboard/marketing-links-data";
import { fillTemplate, formatPaise } from "@/lib/format";
import { emailLinkId } from "@/lib/marketing/links";
import type { LinkNumbers } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { storyHref } from "../marketing/LinkCard";
import { countWith, MiniFunnel } from "../marketing/parts";
import { Panel } from "../ui/controls";

/**
 * What a sent campaign's emails brought (owners): visits through its links,
 * chats and bookings, ever (the links carry `utm_id=em-…`), and its story on
 * the Marketing page. Nothing shows until it's loaded or when it fails.
 */
export function CampaignResults({ campaignId, words }: { campaignId: string; words: DashboardContent["marketing"] }) {
  const link = emailLinkId(campaignId);
  const [totals, setTotals] = useState<{ link: string; numbers: LinkNumbers } | null>(null);

  useEffect(() => {
    let active = true;
    loadLinkStory(link, null).then(
      (story) => active && story && setTotals({ link, numbers: story.totals }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [link]);

  const numbers = totals?.link === link ? totals.numbers : null;
  if (!numbers) return null;
  const w = words.campaign;
  return (
    <Panel title={w.title}>
      {numbers.visits === 0 ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <MousePointerClick className="mt-0.5 size-4 shrink-0" aria-hidden />
          {w.none}
        </p>
      ) : (
        <div className="space-y-3">
          <p className="sr-only">
            {fillTemplate(w.line, {
              visits: countWith(numbers.visits, words.units.visits),
              chats: countWith(numbers.chats, words.units.chats),
              bookings: countWith(numbers.bookings, words.units.bookings),
            })}
          </p>
          <div aria-hidden>
            <MiniFunnel numbers={numbers} words={words} />
          </div>
          {numbers.paise !== null && numbers.paise > 0 ? (
            <p className="text-sm text-muted">
              <span className="font-display text-lg font-semibold tabular-nums text-fg">{formatPaise(numbers.paise, "en")}</span> {words.brought}
            </p>
          ) : null}
        </div>
      )}
      <Link href={storyHref(link)} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline">
        {w.open}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Panel>
  );
}
