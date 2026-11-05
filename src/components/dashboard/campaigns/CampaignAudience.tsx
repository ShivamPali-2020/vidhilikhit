"use client";

import { Check, ChevronDown, Loader2, Plus, UserCheck, Users } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { createTag, isDuplicate, tagClient, untagClient } from "@/lib/dashboard/client-types-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTypes, Subscriber } from "@/types";
import type { CampaignFields } from "@/lib/dashboard/marketing-data";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { ChoiceChips, Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { ClientPicker, type Person } from "./ClientPicker";

type Labels = DashboardContent["campaigns"]["editor"];

/** Names shown before "and N more". */
const SHOWN = 12;
/** The tag select's "New tag…" choice. */
const NEW_TAG = "new";

export type AudienceData = {
  /** Everyone who said yes or no, by email. */
  subscribers: Map<string, Subscriber>;
  /** Everyone who booked: their name, by email. */
  clients: Map<string, string>;
  /** Who is Loyal now. */
  loyal: Set<string>;
  types: ClientTypes;
};

/** Everyone who could be picked (booked, said yes or no, or has a tag), by name. */
export const peopleOf = (data: AudienceData): Person[] => {
  const tagged = [...data.types.members].filter(([, ids]) => ids.length > 0).map(([email]) => email);
  return [...new Set([...data.clients.keys(), ...data.subscribers.keys(), ...tagged])]
    .map((email): Person => {
      const row = data.subscribers.get(email);
      return { email, name: data.clients.get(email) || row?.name || "", answer: row ? (row.subscribed ? "yes" : "no") : "notAsked" };
    })
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
};

/**
 * Who a campaign's group is, and who of them gets it: for everyone and the
 * Loyal clients, those who said yes; for clients picked by hand (chosen, or
 * a tag), everyone but those who said no. The backend works it out the same
 * way when it sends.
 */
export const audienceOf = (draft: Pick<CampaignFields, "audience" | "chosen" | "tagId">, data: AudienceData) => {
  const group =
    draft.audience === "all"
      ? new Set([...data.clients.keys(), ...data.subscribers.keys()])
      : draft.audience === "loyal"
        ? data.loyal
        : draft.audience === "tag"
          ? new Set([...data.types.members].filter(([, ids]) => draft.tagId !== null && ids.includes(draft.tagId)).map(([email]) => email))
          : new Set(draft.chosen.map((email) => email.trim().toLowerCase()).filter((email) => email.includes("@")));
  const everyone = [...group];
  const handPicked = draft.audience === "chosen" || draft.audience === "tag";
  const answer = (email: string) => data.subscribers.get(email)?.subscribed;
  const yes = everyone.filter((email) => answer(email) === true);
  return {
    handPicked,
    group: everyone,
    getting: handPicked ? everyone.filter((email) => answer(email) !== false) : yes,
    yes,
    notAsked: everyone.filter((email) => answer(email) === undefined),
    saidNo: everyone.filter((email) => answer(email) === false),
  };
};

type CampaignAudienceProps = {
  draft: CampaignFields;
  set: (patch: Partial<CampaignFields>) => void;
  data: AudienceData;
  /** Tags changed here (one made, someone put in or taken out): saved already. */
  onTypes: (types: ClientTypes) => void;
  /** The campaign's saved tag was removed. */
  tagGone: boolean;
  /** An owner says a client agreed another way: they're subscribed. */
  onAgreed: (email: string) => Promise<void>;
  labels: Labels;
};

/**
 * Who gets a campaign: everyone who said yes, the Loyal clients who said
 * yes, a tag, or clients picked here. A tag and picked clients get it whether
 * or not they said yes (the owner chose each one), never those who
 * unsubscribed. A tag can be made here ("Family") and its clients ticked,
 * saved at once. Below: how many get it and who; for everyone and Loyal,
 * those who never said yes can be added when they agreed another way.
 */
export function CampaignAudience({ draft, set, data, onTypes, tagGone, onAgreed, labels: e }: CampaignAudienceProps) {
  const { content } = useDashboard();
  const toast = useToast();
  const tagNameId = useId();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  /** The tag's member being saved, or "tag" while one is made. */
  const [saving, setSaving] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [tagName, setTagName] = useState("");
  const [membersOpen, setMembersOpen] = useState(false);
  const { handPicked, group, getting, yes, notAsked, saidNo } = audienceOf(draft, data);
  const people = peopleOf(data);
  const nameOf = (email: string) => data.clients.get(email) || data.subscribers.get(email)?.name || email;
  const tag = data.types.tags.find((item) => item.id === draft.tagId) ?? null;
  const tagMembers = new Set(tag ? [...data.types.members].filter(([, ids]) => ids.includes(tag.id)).map(([email]) => email) : []);
  const chosen = new Set(draft.chosen.map((email) => email.trim().toLowerCase()));
  const share = group.length === 0 ? 0 : Math.round((getting.length / group.length) * 100);
  const hint = { all: e.allHint, loyal: e.loyalHint, tag: e.tagHint, chosen: e.chosenHint }[draft.audience];
  const makingTag = making || (draft.audience === "tag" && data.types.tags.length === 0);

  const agree = async (email: string) => {
    setAdding(email);
    try {
      await onAgreed(email);
    } finally {
      setAdding(null);
    }
  };

  const pickChosen = (emails: string[], on: boolean) => {
    const changing = new Set(emails);
    const kept = draft.chosen.filter((email) => !changing.has(email.trim().toLowerCase()));
    set({ chosen: on ? [...kept, ...emails] : kept });
  };

  /** A new tag (or the one already called that), chosen for the campaign; then who's in it. */
  const makeTag = async () => {
    const name = tagName.trim();
    if (!name) return;
    const existing = data.types.tags.find((item) => item.name.toLowerCase() === name.toLowerCase());
    const done = (id: string) => {
      set({ tagId: id });
      setMaking(false);
      setTagName("");
      setMembersOpen(true);
    };
    if (existing) return done(existing.id);
    setSaving("tag");
    try {
      const made = await createTag(name);
      onTypes({ ...data.types, tags: [...data.types.tags, made].sort((a, b) => a.name.localeCompare(b.name)) });
      done(made.id);
      toast({ text: fillTemplate(e.tagMade, { tag: made.name }) });
    } catch (error) {
      toast({ text: isDuplicate(error) ? e.tagExists : content.common.error, tone: "error" });
    } finally {
      setSaving(null);
    }
  };

  /** Puts a client in the campaign's tag or takes them out, saved at once. */
  const pickMember = async (email: string, on: boolean) => {
    if (!tag) return;
    setSaving(email);
    try {
      if (on) await tagClient(tag.id, email);
      else await untagClient(tag.id, email);
      const ids = data.types.members.get(email) ?? [];
      onTypes({ ...data.types, members: new Map(data.types.members).set(email, on ? [...ids, tag.id] : ids.filter((id) => id !== tag.id)) });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(null);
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
      <p className="mt-3 text-sm text-muted">{hint}</p>

      {draft.audience === "tag" ? (
        <div className="mt-3 space-y-3">
          {makingTag ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void makeTag();
              }}
            >
              <label htmlFor={tagNameId} className="sr-only">
                {e.tagName}
              </label>
              <input
                id={tagNameId}
                autoFocus={data.types.tags.length > 0}
                value={tagName}
                maxLength={40}
                onChange={(event) => setTagName(event.target.value)}
                placeholder={e.tagNamePlaceholder}
                className={cn(fieldClass, "mt-0 max-w-64 flex-1 basis-40 py-0 [&:not(textarea)]:h-10")}
              />
              <Button type="submit" className="h-10 px-4" disabled={saving !== null || !tagName.trim()}>
                {saving === "tag" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                {e.tagCreate}
              </Button>
              {data.types.tags.length > 0 ? (
                <Button variant="ghost" className="h-10 px-3" onClick={() => setMaking(false)}>
                  {e.tagCancel}
                </Button>
              ) : null}
            </form>
          ) : (
            <NativeSelect
              label={e.tagPick}
              placeholder={e.tagNone}
              value={tag?.id ?? ""}
              options={[...data.types.tags.map((item) => ({ value: item.id, label: item.name })), { value: NEW_TAG, label: e.tagNew }]}
              onChange={(value) => (value === NEW_TAG ? setMaking(true) : set({ tagId: value || null }))}
              className="max-w-64"
            />
          )}
          {data.types.tags.length === 0 ? <p className="text-xs text-muted">{e.noTags}</p> : null}
          {!tag && tagGone && !makingTag ? <p className="text-sm text-rose-700 dark:text-rose-300">{e.tagGone}</p> : null}
          {tag ? (
            <div>
              {tagMembers.size > 0 ? (
                <button
                  type="button"
                  onClick={() => setMembersOpen(!membersOpen)}
                  aria-expanded={membersOpen}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
                >
                  <Users className="size-4" aria-hidden />
                  {fillTemplate(e.tagMembers, { tag: tag.name, count: tagMembers.size })}
                  <ChevronDown className={cn("size-4 transition-transform", membersOpen && "rotate-180")} aria-hidden />
                </button>
              ) : (
                <p className="text-sm font-semibold text-fg">{fillTemplate(e.tagEmpty, { tag: tag.name })}</p>
              )}
              {membersOpen || tagMembers.size === 0 ? (
                <div className="mt-2">
                  <ClientPicker people={people} picked={tagMembers} onPick={(email, on) => void pickMember(email, on)} blockSaidNo={false} saving={saving} labels={e.picker} />
                  <p className="mt-1.5 text-xs text-muted">{e.tagSavesAtOnce}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {draft.audience === "chosen" ? (
        <div className="mt-3">
          <ClientPicker
            people={people}
            picked={chosen}
            onPick={(email, on) => pickChosen([email], on)}
            onPickMany={pickChosen}
            blockSaidNo
            labels={e.picker}
          />
        </div>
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
        <p className="mt-2 text-xs text-muted">
          {handPicked
            ? group.length === 0
              ? e.pickedNone
              : fillTemplate(e.pickedSplit, { yes: yes.length, notAsked: notAsked.length })
            : fillTemplate(e.inGroup, { subscribed: getting.length, count: group.length })}
        </p>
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
        {handPicked && notAsked.length > 0 ? <p className="mt-3 text-xs text-muted">{e.pickedNotAsked}</p> : null}
      </div>

      {!handPicked && notAsked.length > 0 ? (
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
