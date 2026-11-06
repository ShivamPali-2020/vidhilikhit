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
import type { AudienceSummary, ClientTypes } from "@/types";
import type { CampaignFields } from "@/lib/dashboard/marketing-data";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { ChoiceChips, Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { ClientPicker } from "./ClientPicker";

type Labels = DashboardContent["campaigns"]["editor"];

/** The tag select's "New tag…" choice. */
const NEW_TAG = "new";

type CampaignAudienceProps = {
  draft: CampaignFields;
  set: (patch: Partial<CampaignFields>) => void;
  /** The tags, with how many clients each holds. */
  types: ClientTypes;
  /** Who it reaches now (the database's count, the same rules it sends by); null while it's first worked out. */
  summary: AudienceSummary | null;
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
 * saved at once. Below: how many get it and the first of them, counted by
 * the database with the rules the backend sends by; for everyone and Loyal,
 * the first who never said yes, to add when they agreed another way.
 */
export function CampaignAudience({ draft, set, types, summary, onTypes, tagGone, onAgreed, labels: e }: CampaignAudienceProps) {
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
  const handPicked = draft.audience === "chosen" || draft.audience === "tag";
  const group = summary?.group ?? 0;
  const getting = summary?.getting ?? 0;
  const tag = types.tags.find((item) => item.id === draft.tagId) ?? null;
  const tagSize = tag ? (types.sizes.get(tag.id) ?? 0) : 0;
  const chosen = new Set(draft.chosen.map((email) => email.trim().toLowerCase()));
  const share = group === 0 ? 0 : Math.round((getting / group) * 100);
  const hint = { all: e.allHint, loyal: e.loyalHint, tag: e.tagHint, chosen: e.chosenHint }[draft.audience];
  const makingTag = making || (draft.audience === "tag" && types.tags.length === 0);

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
    const existing = types.tags.find((item) => item.name.toLowerCase() === name.toLowerCase());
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
      onTypes({ ...types, tags: [...types.tags, made].sort((a, b) => a.name.localeCompare(b.name)) });
      done(made.id);
      toast({ text: fillTemplate(e.tagMade, { tag: made.name }) });
    } catch (error) {
      toast({ text: isDuplicate(error) ? e.tagExists : content.common.error, tone: "error" });
    } finally {
      setSaving(null);
    }
  };

  /** Puts a client in the campaign's tag or takes them out, saved at once; false when it didn't save. */
  const pickMember = async (email: string, on: boolean): Promise<boolean> => {
    if (!tag) return false;
    setSaving(email);
    try {
      if (on) await tagClient(tag.id, email);
      else await untagClient(tag.id, email);
      onTypes({ ...types, sizes: new Map(types.sizes).set(tag.id, Math.max(0, tagSize + (on ? 1 : -1))) });
      return true;
    } catch {
      toast({ text: content.common.error, tone: "error" });
      return false;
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
                autoFocus={types.tags.length > 0}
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
              {types.tags.length > 0 ? (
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
              options={[...types.tags.map((item) => ({ value: item.id, label: item.name })), { value: NEW_TAG, label: e.tagNew }]}
              onChange={(value) => (value === NEW_TAG ? setMaking(true) : set({ tagId: value || null }))}
              className="max-w-64"
            />
          )}
          {types.tags.length === 0 ? <p className="text-xs text-muted">{e.noTags}</p> : null}
          {!tag && tagGone && !makingTag ? <p className="text-sm text-rose-700 dark:text-rose-300">{e.tagGone}</p> : null}
          {tag ? (
            <div>
              {tagSize > 0 ? (
                <button
                  type="button"
                  onClick={() => setMembersOpen(!membersOpen)}
                  aria-expanded={membersOpen}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
                >
                  <Users className="size-4" aria-hidden />
                  {fillTemplate(e.tagMembers, { tag: tag.name, count: tagSize.toLocaleString("en-IN") })}
                  <ChevronDown className={cn("size-4 transition-transform", membersOpen && "rotate-180")} aria-hidden />
                </button>
              ) : (
                <p className="text-sm font-semibold text-fg">{fillTemplate(e.tagEmpty, { tag: tag.name })}</p>
              )}
              {membersOpen || tagSize === 0 ? (
                <div className="mt-2">
                  <ClientPicker tag={tag.id} onPick={pickMember} blockSaidNo={false} saving={saving} labels={e.picker} />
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
              key={getting}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="font-display text-3xl font-semibold tabular-nums text-fg"
            >
              {getting.toLocaleString("en-IN")}
            </m.span>
          </AnimatePresence>
          <p className="text-sm font-medium text-fg">
            {getting === 0 ? e.goesToNobody : getting === 1 ? e.goesToOne : fillTemplate(e.goesTo, { count: getting.toLocaleString("en-IN") })}
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-border/70" role="presentation">
          <m.div className="h-full rounded-full bg-accent" initial={false} animate={{ width: `${share}%` }} transition={{ duration: 0.4 }} />
        </div>
        <p className="mt-2 text-xs text-muted">
          {handPicked
            ? group === 0
              ? e.pickedNone
              : fillTemplate(e.pickedSplit, { yes: (summary?.yes ?? 0).toLocaleString("en-IN"), notAsked: (summary?.notAsked ?? 0).toLocaleString("en-IN") })
            : fillTemplate(e.inGroup, { subscribed: getting.toLocaleString("en-IN"), count: group.toLocaleString("en-IN") })}
        </p>
        {summary && summary.preview.length > 0 ? (
          <div className="mt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{e.whoGets}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {summary.preview.map((person) => (
                <li key={person.email} title={person.email} className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-fg">
                  <Check className="size-3 text-emerald-700 dark:text-emerald-300" aria-hidden />
                  {person.name || person.email}
                </li>
              ))}
              {getting > summary.preview.length ? <li className="px-1 py-1 text-xs text-muted">{fillTemplate(e.andMore, { count: (getting - summary.preview.length).toLocaleString("en-IN") })}</li> : null}
            </ul>
          </div>
        ) : null}
        {handPicked && (summary?.notAsked ?? 0) > 0 ? <p className="mt-3 text-xs text-muted">{e.pickedNotAsked}</p> : null}
      </div>

      {!handPicked && summary && summary.notAsked > 0 ? (
        <div className="mt-3 rounded-2xl border border-border">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-fg"
          >
            {summary.notAsked === 1 ? e.notAskedOne : fillTemplate(e.notAsked, { count: summary.notAsked.toLocaleString("en-IN") })}
            <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          <AnimatePresence initial={false}>
            {open ? (
              <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <p className="px-4 text-xs text-muted">{e.notAskedText}</p>
                <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto px-4 pb-2">
                  {summary.unasked.map(({ email, name }) => (
                    <li key={email} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-fg">{name || email}</p>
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
                  {summary.notAsked > summary.unasked.length ? (
                    <li className="py-2 text-xs text-muted">{fillTemplate(e.andMore, { count: (summary.notAsked - summary.unasked.length).toLocaleString("en-IN") })}</li>
                  ) : null}
                </ul>
              </m.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}
      {summary && summary.saidNo > 0 ? <p className="mt-3 text-xs text-muted">{fillTemplate(e.saidNo, { count: summary.saidNo.toLocaleString("en-IN") })}</p> : null}
    </Panel>
  );
}
