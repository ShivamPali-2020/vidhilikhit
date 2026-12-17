"use client";

import { ChevronRight, Monitor, Smartphone, Tablet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { loadClientVisits } from "@/lib/dashboard/client-data";
import { furthestStep, minutesOf, pagesOf, STRONG_STEPS, visitOrigin } from "@/lib/insights/client-visits";
import { pageNameOf } from "@/lib/marketing/cards";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientVisit } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { JourneyButton, PersonJourneyProvider } from "../insights/person/PersonJourney";
import { Panel } from "../ui/controls";

const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const;
/** Visits shown before "Show more", and pages shown in a visit's trail. */
const SHOWN = 5;
const PAGES_SHOWN = 4;

type Words = ReturnType<typeof useDashboard>["content"]["clients"]["detail"]["visits"];

function VisitRow({ visit, words, origin, pageName }: { visit: ClientVisit; words: Words; origin: string | null; pageName: (path: string) => string }) {
  const Icon = DEVICE_ICON[visit.device] ?? Monitor;
  const minutes = minutesOf(visit);
  const step = furthestStep(visit.steps);
  // The service page and its booking page share a name: shown once in a row.
  const pages = pagesOf(visit.events)
    .map(pageName)
    .filter((name, index, list) => name !== list[index - 1]);
  return (
    <li className="flex gap-3 py-3">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-muted" title={words.devices[visit.device]}>
        <Icon className="size-4" aria-hidden />
        <span className="sr-only">{words.devices[visit.device]}</span>
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium text-fg">{formatWeekdayDateTime(visit.startedAt, "en", IST)}</span>
          <span className="text-muted">{[minutes > 0 ? fillTemplate(words.minutes, { count: minutes }) : words.underMinute, visit.city].filter(Boolean).join(" · ")}</span>
        </p>
        <p className="text-sm text-muted">{origin ? fillTemplate(words.from, { source: origin }) : words.direct}</p>
        {pages.length > 0 ? (
          <p className="text-sm text-fg [overflow-wrap:anywhere]">
            {pages.slice(0, PAGES_SHOWN).join("  →  ")}
            {pages.length > PAGES_SHOWN ? <span className="text-muted"> {fillTemplate(words.more, { count: pages.length - PAGES_SHOWN })}</span> : null}
          </p>
        ) : null}
        {step || visit.booking ? (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {step ? (
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STRONG_STEPS.includes(step) ? "bg-accent/15 text-accent" : "bg-subtle text-muted")}>{words.steps[step]}</span>
            ) : null}
            {visit.booking ? (
              <Link
                href={`/dashboard/booking/?id=${visit.booking.id}`}
                className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {fillTemplate(words.booked, { reference: visit.booking.reference })}
                <ChevronRight className="size-3" aria-hidden />
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** The button under the visits that opens their whole journey. */
function SeeJourney({ email }: { email: string }) {
  const { content } = useDashboard();
  return <JourneyButton who={{ email }} name={email} className="h-10 px-4">{content.insights.person.seeAll}</JourneyButton>;
}

/**
 * The Website visits panel on a client's page: visits they made while
 * signed in (`client_visits()`, the 20 newest of the last 90 days), newest
 * first, each with when and how long, where it came from (the saved link's
 * name, else the source), the pages in order, how far it got and the
 * booking it led to. See their whole journey opens every visit kept for
 * them, signed in or not, page by page (`PersonJourneyProvider`). Owners and
 * the team; loaded straight from Supabase.
 */
export function ClientVisits({ email, serviceNames }: { email: string; serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const w = content.clients.detail.visits;
  const [visits, setVisits] = useState<ClientVisit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let active = true;
    loadClientVisits(email).then(
      (rows) => active && setVisits(rows),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [email]);

  const pageName = (path: string) =>
    pageNameOf(path, { home: w.pageNames.home, services: w.pageNames.services, other: content.insights.other, tools: content.marketing.sheet.page.tools }, serviceNames);
  const sourceWords = { direct: content.insights.direct, other: content.insights.other, unknown: content.insights.unknown };

  return (
    <Panel title={w.title} text={w.note}>
      {failed ? (
        <p role="alert" className="text-sm text-muted">
          {w.error}
        </p>
      ) : visits === null ? (
        <p role="status" className="text-sm text-muted">
          {w.loading}
        </p>
      ) : visits.length === 0 ? (
        <p className="text-sm text-muted">{w.empty}</p>
      ) : (
        <>
          <ol className="-my-1 divide-y divide-border">
            {(all ? visits : visits.slice(0, SHOWN)).map((visit) => (
              <VisitRow key={visit.id} visit={visit} words={w} origin={visitOrigin(visit, sourceWords)} pageName={pageName} />
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!all && visits.length > SHOWN ? (
              <Button variant="ghost" onClick={() => setAll(true)}>
                {fillTemplate(w.showMore, { count: visits.length - SHOWN })}
              </Button>
            ) : null}
            <PersonJourneyProvider serviceNames={serviceNames} onClient>
              <SeeJourney email={email} />
            </PersonJourneyProvider>
          </div>
        </>
      )}
    </Panel>
  );
}
