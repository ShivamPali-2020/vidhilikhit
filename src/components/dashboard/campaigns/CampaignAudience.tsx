"use client";

import { Check, ChevronDown, Loader2, UserCheck, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTypes, Subscriber } from "@/types";
import type { CampaignFields } from "@/lib/dashboard/marketing-data";
import type { DashboardContent } from "../dashboard.schema";
import { ChoiceChips, Panel } from "../ui/controls";

type Labels = DashboardContent["campaigns"]["editor"];

/** Names shown before "and N more". */
const SHOWN = 12;

export type AudienceData = {
  /** Everyone who said yes or no, by email. */
  subscribers: Map<string, Subscriber>;
  /** Everyone who booked: their name, by email. */
  clients: Map<string, string>;
  /** Who is Loyal now. */
  loyal: Set<string>;
  types: ClientTypes;
};

/** Who a campaign's group is, and who of them gets it (only those who said yes). */
export const audienceOf = (draft: Pick<CampaignFields, "audience" | "chosen" | "tagId">, data: AudienceData) => {
  const group =
    draft.audience === "all"
      ? new Set([...data.clients.keys(), ...data.subscribers.keys()])
      : draft.audience === "loyal"
        ? data.loyal
        : draft.audience === "tag"
          ? new Set([...data.types.members].filter(([, ids]) => draft.tagId !== null && ids.includes(draft.tagId)).map(([email]) => email))
          : new Set(draft.chosen.map((email) => email.trim().toLowerCase()));
  const everyone = [...group];
  return {
    group: everyone,
    getting: everyone.filter((email) => data.subscribers.get(email)?.subscribed === true),
    notAsked: everyone.filter((email) => !data.subscribers.has(email)),
    saidNo: everyone.filter((email) => data.subscribers.get(email)?.subscribed === false),
  };
};

type CampaignAudienceProps = {
  draft: CampaignFields;
  set: (patch: Partial<CampaignFields>) => void;
  data: AudienceData;
  /** The campaign's saved tag was removed. */
  tagGone: boolean;
  /** An owner says a client agreed another way: they're subscribed. */
  onAgreed: (email: string) => Promise<void>;
  labels: Labels;
};

/**
 * Who gets a campaign: the group (everyone, Loyal clients, a tag, or clients
 * chosen on the Clients page), then how many of them get it and who, since
 * only clients who said yes are emailed. Those who never said yes or no can
 * be added when they agreed another way ("They agreed"); those who said no
 * never are.
 */
export function CampaignAudience({ draft, set, data, tagGone, onAgreed, labels: e }: CampaignAudienceProps) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const { group, getting, notAsked, saidNo } = audienceOf(draft, data);
  const nameOf = (email: string) => data.clients.get(email) || data.subscribers.get(email)?.name || email;
  const tag = data.types.tags.find((item) => item.id === draft.tagId) ?? null;
  const share = group.length === 0 ? 0 : Math.round((getting.length / group.length) * 100);

  const agree = async (email: string) => {
    setAdding(email);
    try {
      await onAgreed(email);
    } finally {
      setAdding(null);
    }
  };

  return (
    <Panel title={e.audience}>
      <ChoiceChips
        label={e.audience}
        value={draft.audience}
        onChange={(audience) => set({ audience })}
        choices={[
          { value: "all", label: e.all },
          { value: "loyal", label: e.loyal },
          { value: "tag", label: e.tag },
          { value: "chosen", label: e.chosen },
        ]}
        className="mt-3"
      />

      {draft.audience === "tag" ? (
        data.types.tags.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{e.noTags}</p>
        ) : (
          <div className="mt-3">
            <NativeSelect
              label={e.tagPick}
              placeholder={e.tagNone}
              value={tag?.id ?? ""}
              options={data.types.tags.map((item) => ({ value: item.id, label: item.name }))}
              onChange={(value) => set({ tagId: value || null })}
              className="max-w-64"
            />
            {!tag && tagGone ? <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{e.tagGone}</p> : null}
          </div>
        )
      ) : null}

      {draft.audience === "chosen" ? (
        draft.chosen.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            {e.chosenEmpty}{" "}
            <Link href="/dashboard/clients/" className="font-semibold text-accent-ink hover:underline">
              {e.pickMore}
            </Link>
          </p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {draft.chosen.map((address) => (
              <li key={address} className="inline-flex items-center gap-1 rounded-full bg-subtle py-1 pl-3 pr-1 text-xs font-medium text-fg">
                {nameOf(address.toLowerCase())}
                <button
                  type="button"
                  onClick={() => set({ chosen: draft.chosen.filter((item) => item !== address) })}
                  aria-label={fillTemplate(e.remove, { email: address })}
                  className="grid size-6 place-items-center rounded-full text-muted hover:bg-border hover:text-fg"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {/* How many get it, and who. */}
      <div className="mt-4 rounded-2xl bg-subtle/60 p-4">
        <div className="flex items-baseline gap-3">
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span
              key={getting.length}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="font-display text-3xl font-semibold tabular-nums text-fg"
            >
              {getting.length}
            </m.span>
          </AnimatePresence>
          <p className="text-sm font-medium text-fg">
            {getting.length === 0 ? e.goesToNobody : getting.length === 1 ? e.goesToOne : fillTemplate(e.goesTo, { count: getting.length })}
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-border/70" role="presentation">
          <m.div className="h-full rounded-full bg-accent" initial={false} animate={{ width: `${share}%` }} transition={{ duration: 0.4 }} />
        </div>
        <p className="mt-2 text-xs text-muted">{fillTemplate(e.inGroup, { subscribed: getting.length, count: group.length })}</p>
        {getting.length > 0 ? (
          <div className="mt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{e.whoGets}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {getting.slice(0, SHOWN).map((email) => (
                <li key={email} title={email} className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-fg">
                  <Check className="size-3 text-emerald-700 dark:text-emerald-300" aria-hidden />
                  {nameOf(email)}
                </li>
              ))}
              {getting.length > SHOWN ? <li className="px-1 py-1 text-xs text-muted">{fillTemplate(e.andMore, { count: getting.length - SHOWN })}</li> : null}
            </ul>
          </div>
        ) : null}
      </div>

      {notAsked.length > 0 ? (
        <div className="mt-3 rounded-2xl border border-border">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-fg"
          >
            {notAsked.length === 1 ? e.notAskedOne : fillTemplate(e.notAsked, { count: notAsked.length })}
            <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          <AnimatePresence initial={false}>
            {open ? (
              <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <p className="px-4 text-xs text-muted">{e.notAskedText}</p>
                <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto px-4 pb-2">
                  {notAsked.map((email) => (
                    <li key={email} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-fg">{nameOf(email)}</p>
                        <p className="truncate text-xs text-muted">{email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void agree(email)}
                        disabled={adding !== null}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-fg transition-colors hover:border-accent-ink/50 disabled:opacity-50"
                      >
                        {adding === email ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <UserCheck className="size-3.5 text-accent-ink" aria-hidden />}
                        {adding === email ? e.adding : e.agreed}
                      </button>
                    </li>
                  ))}
                </ul>
              </m.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}
      {saidNo.length > 0 ? <p className="mt-3 text-xs text-muted">{fillTemplate(e.saidNo, { count: saidNo.length })}</p> : null}
    </Panel>
  );
}
