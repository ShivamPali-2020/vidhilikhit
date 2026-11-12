"use client";

import { Award, Loader2, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { NativeSelect, type SelectGroup } from "@/components/common/form/NativeSelect";
import { fieldClass } from "@/components/common/form/styles";
import {
  BADGE_CLASS,
  hasBadge,
  meetsBadgeRule,
  standingFromPlans,
  type BadgeColor,
  type BadgeKind,
  type BadgeOverrides,
  type BadgeSetting,
} from "@/lib/clients/badges";
import { LOYAL_SESSIONS, loyaltyOf } from "@/lib/clients/loyalty";
import {
  createOrShowBadge,
  DuplicateBadgeError,
  loadBadgeSettings,
  loadClientBadgeOverrides,
  setClientBadge,
} from "@/lib/dashboard/badges-data";
import { createTag, isDuplicate, loadClientTypes, setLoyalty, tagClient, untagClient } from "@/lib/dashboard/client-types-data";
import { loadClientSubscriptions } from "@/lib/dashboard/subscriptions-data";
import { fillTemplate } from "@/lib/format";
import { planWordsIn } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { ClientSubscription, ClientTag, ClientTypes as Types } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { BadgeColorPicker } from "./BadgeColorPicker";

type Labels = DashboardContent["clients"]["types"];

const badgeNameOf = (tag: ClientTag) => planWordsIn(tag.label, "en") || tag.name;

/** "Loyal", custom badges (coloured with Award) and up to `max` items total, then "+N". */
export function ClientTypeBadges({ loyal, tags, labels, max = 2 }: { loyal: boolean; tags: readonly ClientTag[]; labels: Labels; max?: number }) {
  if (!loyal && tags.length === 0) return null;
  const ordered = [...tags].sort((a, b) => Number(Boolean(b.shown)) - Number(Boolean(a.shown)));
  return (
    <>
      {loyal ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-gold/20 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
          <Award className="size-3" aria-hidden />
          {labels.loyal}
        </span>
      ) : null}
      {ordered.slice(0, max).map((tag) =>
        tag.shown ? (
          <span key={tag.id} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", BADGE_CLASS[tag.color ?? "amber"])}>
            <Award className="size-3" aria-hidden />
            {badgeNameOf(tag)}
          </span>
        ) : (
          <span key={tag.id} className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">
            {tag.name}
          </span>
        ),
      )}
      {ordered.length > max ? <span className="shrink-0 text-[11px] font-semibold text-muted">{fillTemplate(labels.more, { count: ordered.length - max })}</span> : null}
    </>
  );
}

/**
 * A client's type, on their page: Loyal (by their sessions held, or an
 * owner's choice), all active **Badges** (built-in Loyalty badges + custom
 * badges, each assignable & unassignable), and private internal **Tags**.
 */
export function ClientTypes({ email, name, sessions }: { email: string; name: string; sessions: number }) {
  const { content, isOwner } = useDashboard();
  const t = content.clients.types;
  const b = content.clients.badges;
  const toast = useToast();
  const ids = { tag: useId(), badge: useId() };
  const [types, setTypes] = useState<Types | null>(null);
  const [badgeSettings, setBadgeSettings] = useState<BadgeSetting[]>([]);
  const [overrides, setOverrides] = useState<BadgeOverrides>({});
  const [plans, setPlans] = useState<ClientSubscription[]>([]);
  const [now] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [addingBadge, setAddingBadge] = useState(false);
  const [newBadgeName, setNewBadgeName] = useState("");
  const [newBadgeColor, setNewBadgeColor] = useState<BadgeColor>("amber");

  useEffect(() => {
    let active = true;
    Promise.all([
      loadClientTypes([email]),
      loadBadgeSettings().catch(() => [] as BadgeSetting[]),
      loadClientBadgeOverrides(email).catch(() => ({} as BadgeOverrides)),
      loadClientSubscriptions(email).catch(() => [] as ClientSubscription[]),
    ]).then(
      ([foundTypes, settings, foundOverrides, foundPlans]) => {
        if (!active) return;
        setTypes(foundTypes);
        setBadgeSettings(settings);
        setOverrides(foundOverrides);
        setPlans(foundPlans);
      },
      () => active && setTypes({ tags: [], sizes: new Map(), members: new Map(), loyalty: new Map() }),
    );
    return () => {
      active = false;
    };
  }, [email]);

  if (!types) return null;

  const loyalOverride = overrides.loyal ?? types.loyalty.get(email);
  const loyalty = loyaltyOf(sessions, loyalOverride);
  const standing = standingFromPlans(sessions, plans, now);

  const builtinEntries = badgeSettings
    .filter((setting) => setting.enabled)
    .map((setting) => {
      const override = setting.kind === "loyal" ? loyalOverride : overrides[setting.kind];
      const ruleHas = meetsBadgeRule(setting.kind, standing, setting.threshold);
      const active = hasBadge(setting.kind, standing, setting.threshold, override);
      const label = planWordsIn(setting.name, "en") || b.kinds[setting.kind].name;
      return { setting, ruleHas, active, label };
    });

  const activeBuiltins = builtinEntries.filter((entry) => entry.active);
  const availableBuiltins = builtinEntries.filter((entry) => !entry.active);

  const mine = types.members.get(email) ?? [];
  const mineTags = types.tags.filter((tag) => mine.includes(tag.id));
  const assignedBadges = mineTags.filter((tag) => tag.shown);
  const unassignedBadges = types.tags.filter((tag) => tag.shown && !mine.includes(tag.id));
  const privateTags = mineTags.filter((tag) => !tag.shown);
  const otherPrivateTags = types.tags.filter((tag) => !tag.shown && !mine.includes(tag.id));

  const status =
    loyalty.by === "owner"
      ? fillTemplate(loyalty.loyal ? t.loyalOwner : t.notLoyalOwner, { count: sessions })
      : loyalty.loyal
        ? fillTemplate(t.loyalCount, { count: sessions })
        : fillTemplate(t.progress, { count: sessions, target: LOYAL_SESSIONS });

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast({ text: done });
    } catch (error) {
      toast({ text: error instanceof DuplicateBadgeError || isDuplicate(error) ? t.tagExists : content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const updateLoyalState = (next: boolean | null) => {
    const loyaltyMap = new Map(types.loyalty);
    const nextOverrides = { ...overrides };
    if (next === null) {
      loyaltyMap.delete(email);
      delete nextOverrides.loyal;
    } else {
      loyaltyMap.set(email, next);
      nextOverrides.loyal = next;
    }
    setTypes({ ...types, loyalty: loyaltyMap });
    setOverrides(nextOverrides);
  };

  const loyal = (next: boolean | null) =>
    run(async () => {
      await setLoyalty(email, next);
      updateLoyalState(next);
    }, fillTemplate(next === null ? t.countSaved : next ? t.loyalSaved : t.notLoyalSaved, { name }));

  const applyBuiltinBadge = (kind: BadgeKind, next: boolean | null, label: string, assign: boolean) =>
    run(async () => {
      await setClientBadge(email, kind, next);
      if (kind === "loyal") {
        updateLoyalState(next);
      } else {
        const nextOverrides = { ...overrides };
        if (next === null) delete nextOverrides[kind];
        else nextOverrides[kind] = next;
        setOverrides(nextOverrides);
      }
    }, fillTemplate(assign ? t.badgeAssigned : t.badgeUnassigned, { badge: label }));

  const setMine = (next: string[], tagList = types.tags) =>
    setTypes({ ...types, tags: tagList, members: new Map(types.members).set(email, next) });

  const assignCustomBadge = (tag: ClientTag) =>
    run(async () => {
      await tagClient(tag.id, email);
      setMine([...mine, tag.id]);
    }, fillTemplate(t.badgeAssigned, { badge: badgeNameOf(tag) }));

  const unassignCustomBadge = (tag: ClientTag) =>
    run(async () => {
      await untagClient(tag.id, email);
      setMine(mine.filter((id) => id !== tag.id));
    }, fillTemplate(t.badgeUnassigned, { badge: badgeNameOf(tag) }));

  const createAndAssignBadge = () =>
    run(async () => {
      const { tag, promoted } = await createOrShowBadge(types.tags, { name: newBadgeName, color: newBadgeColor });
      if (!mine.includes(tag.id)) await tagClient(tag.id, email);
      const nextTags = promoted
        ? types.tags.map((item) => (item.id === tag.id ? tag : item))
        : [...types.tags, tag].sort((a, bItem) => a.name.localeCompare(bItem.name));
      const nextMine = mine.includes(tag.id) ? mine : [...mine, tag.id];
      setMine(nextMine, nextTags);
      setAddingBadge(false);
      setNewBadgeName("");
    }, fillTemplate(t.badgeAssigned, { badge: newBadgeName.trim() }));

  const addPrivateTag = (tag: ClientTag) =>
    run(async () => {
      await tagClient(tag.id, email);
      setMine([...mine, tag.id]);
    }, fillTemplate(t.tagged, { tag: tag.name }));

  const addNewPrivateTag = () =>
    run(async () => {
      const tag = await createTag(newTagName);
      await tagClient(tag.id, email);
      setMine([...mine, tag.id], [...types.tags, tag].sort((a, bItem) => a.name.localeCompare(bItem.name)));
      setAddingTag(false);
      setNewTagName("");
    }, fillTemplate(t.tagged, { tag: newTagName.trim() }));

  const removePrivateTag = (tag: ClientTag) =>
    run(async () => {
      await untagClient(tag.id, email);
      setMine(mine.filter((id) => id !== tag.id));
    }, fillTemplate(t.untagged, { tag: tag.name }));

  const badgeGroups: SelectGroup[] = [
    {
      label: b.title,
      options: availableBuiltins.map((entry) => ({ value: `kind:${entry.setting.kind}`, label: entry.label })),
    },
    {
      label: b.custom.title,
      options: unassignedBadges.map((tag) => ({ value: `tag:${tag.id}`, label: badgeNameOf(tag) })),
    },
  ];

  const totalActiveBadges = activeBuiltins.length + assignedBadges.length;

  return (
    <Panel title={t.title} text={t.text}>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", loyalty.loyal ? "bg-brand-gold/20 text-accent-ink" : "bg-subtle text-muted")}>
          <Award className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 basis-40">
          <span className={cn("block text-sm font-semibold", loyalty.loyal ? "text-fg" : "text-muted")}>{loyalty.loyal ? t.loyal : status}</span>
          {loyalty.loyal ? <span className="block text-xs text-muted">{status}</span> : null}
          {!loyalty.loyal && loyalty.by === "count" ? (
            // One dot per session towards Loyal.
            <span className="mt-1.5 flex gap-1" aria-hidden>
              {Array.from({ length: LOYAL_SESSIONS }, (_, index) => (
                <span key={index} className={cn("size-2 rounded-full", index < sessions ? "bg-brand-gold" : "bg-border")} />
              ))}
            </span>
          ) : null}
        </span>
        {isOwner ? (
          <span className="flex flex-wrap gap-2">
            <Button variant="secondary" className="h-9 px-4" disabled={busy} onClick={() => void loyal(!loyalty.loyal)}>
              {loyalty.loyal ? t.removeLoyal : t.markLoyal}
            </Button>
            {loyalty.by === "owner" ? (
              <Button variant="ghost" className="h-9 px-3" disabled={busy} onClick={() => void loyal(null)}>
                {t.backToCount}
              </Button>
            ) : null}
          </span>
        ) : null}
      </div>

      {/* All client-visible badges: built-in Loyalty badges + custom badges */}
      <div className="mt-5 border-t border-border pt-4">
        <p className="text-sm font-semibold text-fg">{t.badges}</p>
        {totalActiveBadges === 0 ? <p className="mt-1 text-sm text-muted">{t.noBadges}</p> : null}
        {totalActiveBadges > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {activeBuiltins.map(({ setting, ruleHas, label }) => (
              <li
                key={`kind-${setting.kind}`}
                className={cn("inline-flex items-center gap-1.5 rounded-full py-1 text-xs font-semibold", BADGE_CLASS[setting.color], isOwner ? "pl-3 pr-1" : "px-3")}
              >
                <Award className="size-3.5" aria-hidden />
                {label}
                {isOwner ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyBuiltinBadge(setting.kind, ruleHas ? false : null, label, false)}
                    aria-label={fillTemplate(t.removeBadge, { badge: label, name })}
                    className="grid size-6 place-items-center rounded-full transition-colors hover:bg-black/10"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </li>
            ))}
            {assignedBadges.map((tag) => {
              const label = badgeNameOf(tag);
              return (
                <li
                  key={tag.id}
                  className={cn("inline-flex items-center gap-1.5 rounded-full py-1 text-xs font-semibold", BADGE_CLASS[tag.color ?? "amber"], isOwner ? "pl-3 pr-1" : "px-3")}
                >
                  <Award className="size-3.5" aria-hidden />
                  {label}
                  {isOwner ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void unassignCustomBadge(tag)}
                      aria-label={fillTemplate(t.removeBadge, { badge: label, name })}
                      className="grid size-6 place-items-center rounded-full transition-colors hover:bg-black/10"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {isOwner ? (
          addingBadge ? (
            <form
              className="mt-3 space-y-3 rounded-2xl border border-border bg-bg p-3.5"
              onSubmit={(event) => {
                event.preventDefault();
                if (newBadgeName.trim()) void createAndAssignBadge();
              }}
            >
              <div>
                <label htmlFor={ids.badge} className="sr-only">
                  {t.newBadgeName}
                </label>
                <input
                  id={ids.badge}
                  autoFocus
                  value={newBadgeName}
                  maxLength={40}
                  onChange={(event) => setNewBadgeName(event.target.value)}
                  placeholder={t.newBadgeName}
                  className={cn(fieldClass, "mt-0 py-0 [&:not(textarea)]:h-10")}
                />
              </div>
              <BadgeColorPicker value={newBadgeColor} onChange={setNewBadgeColor} labels={b.colours} />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" className="h-9 px-4" disabled={busy || !newBadgeName.trim()}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  {t.create}
                </Button>
                <Button variant="ghost" className="h-9 px-3" onClick={() => setAddingBadge(false)}>
                  {t.cancel}
                </Button>
              </div>
            </form>
          ) : (
            <NativeSelect
              label={t.assignBadge}
              placeholder={t.assignBadge}
              value=""
              disabled={busy}
              groups={badgeGroups}
              options={[{ value: "new", label: t.newBadge }]}
              onChange={(value) => {
                if (value === "new") {
                  setAddingBadge(true);
                } else if (value.startsWith("kind:")) {
                  const kind = value.slice(5) as BadgeKind;
                  const entry = availableBuiltins.find((item) => item.setting.kind === kind);
                  if (entry) void applyBuiltinBadge(kind, entry.ruleHas ? null : true, entry.label, true);
                } else if (value.startsWith("tag:")) {
                  const id = value.slice(4);
                  const tag = unassignedBadges.find((item) => item.id === id);
                  if (tag) void assignCustomBadge(tag);
                }
              }}
              className="mt-3 max-w-64"
            />
          )
        ) : null}
      </div>

      {/* Private team-only tags */}
      <div className="mt-5 border-t border-border pt-4">
        <p className="text-sm font-semibold text-fg">{t.tags}</p>
        {privateTags.length === 0 ? <p className="mt-1 text-sm text-muted">{t.noTags}</p> : null}
        <ul className="mt-2 flex flex-wrap gap-2">
          {privateTags.map((tag) => (
            <li key={tag.id} className={cn("inline-flex items-center gap-1 rounded-full bg-subtle py-1 text-xs font-semibold text-fg", isOwner ? "pl-3 pr-1" : "px-3")}>
              {tag.name}
              {isOwner ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removePrivateTag(tag)}
                  aria-label={fillTemplate(t.removeTag, { tag: tag.name, name })}
                  className="grid size-6 place-items-center rounded-full text-muted hover:bg-border hover:text-fg"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {isOwner ? (
          addingTag ? (
            <form
              className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (newTagName.trim()) void addNewPrivateTag();
              }}
            >
              <label htmlFor={ids.tag} className="sr-only">
                {t.newTagName}
              </label>
              <input
                id={ids.tag}
                autoFocus
                value={newTagName}
                maxLength={40}
                onChange={(event) => setNewTagName(event.target.value)}
                placeholder={t.newTagName}
                className={cn(fieldClass, "mt-0 max-w-56 flex-1 py-0 [&:not(textarea)]:h-10")}
              />
              <Button type="submit" className="h-10 px-4" disabled={busy || !newTagName.trim()}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {t.create}
              </Button>
              <Button variant="ghost" className="h-10 px-3" onClick={() => setAddingTag(false)}>
                {t.cancel}
              </Button>
            </form>
          ) : (
            <NativeSelect
              label={t.addTag}
              placeholder={t.addTag}
              value=""
              disabled={busy}
              options={[...otherPrivateTags.map((tag) => ({ value: tag.id, label: tag.name })), { value: "new", label: t.newTag }]}
              onChange={(value) => {
                if (value === "new") setAddingTag(true);
                else {
                  const tag = otherPrivateTags.find((item) => item.id === value);
                  if (tag) void addPrivateTag(tag);
                }
              }}
              className="mt-3 max-w-64"
            />
          )
        ) : null}
      </div>
    </Panel>
  );
}
