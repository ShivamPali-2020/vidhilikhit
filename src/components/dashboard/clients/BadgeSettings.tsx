"use client";

import { Award, Check, ChevronDown, Loader2, PencilLine, Plus, Users, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { i18nConfig } from "@/config/i18n.config";
import { BADGE_CLASS, type BadgeColor, type BadgeKind, type BadgeSetting } from "@/lib/clients/badges";
import {
  createOrShowBadge,
  DuplicateBadgeError,
  loadBadgeSettings,
  loadGrantedBadgesByKind,
  saveBadgeSetting,
  saveTagBadge,
  setClientBadge,
  updateBadgeWords,
} from "@/lib/dashboard/badges-data";
import { isDuplicate, tagClient, untagClient } from "@/lib/dashboard/client-types-data";
import { fillTemplate } from "@/lib/format";
import { planWordsIn } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, ClientTypes, Locale, PlanWords } from "@/types";
import { ClientPicker } from "../campaigns/ClientPicker";
import { useDashboard } from "../DashboardShell";
import { Segmented, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { BadgeColorPicker } from "./BadgeColorPicker";

type BadgeSettingsProps = {
  types: ClientTypes;
  onTypes: (types: ClientTypes) => void;
  /** Syncs the Clients list rows immediately when a badge is assigned or unassigned. */
  onMembershipChange?: (tagId: string, email: string, on: boolean) => void;
  /** Syncs the Clients list rows when Loyal is granted or cleared. */
  onLoyalChange?: () => void;
  open?: boolean;
  onToggle?: () => void;
  render?: "trigger" | "panel" | "all";
};

const EMPTY_GRANTS: Record<BadgeKind, Set<string>> = { regular: new Set(), loyal: new Set(), premium: new Set(), longterm: new Set() };

/**
 * The loyalty badges' settings (owners, on the Clients page): each automatic
 * badge's name in each language, colour, threshold (sessions, or months for
 * Long-term), whether it's on, and direct per-client assignment; plus **Your
 * own badges** where owners can create, edit, assign/unassign, or remove
 * custom badges.
 */
export function BadgeSettings({ types, onTypes, onMembershipChange, onLoyalChange, open: controlledOpen, onToggle, render = "all" }: BadgeSettingsProps) {
  const { content } = useDashboard();
  const b = content.clients.badges;
  const cu = b.custom;
  const t = content.clients.types;
  const toast = useToast();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const toggleOpen = onToggle ?? (() => setInternalOpen((current) => !current));
  const [settings, setSettings] = useState<BadgeSetting[] | null>(null);
  const [grantedByKind, setGrantedByKind] = useState<Record<BadgeKind, Set<string>>>(EMPTY_GRANTS);
  const [assigningKind, setAssigningKind] = useState<BadgeKind | null>(null);
  const [language, setLanguage] = useState<Locale>("en");
  const [saving, setSaving] = useState<BadgeKind | null>(null);
  // Adding, editing, and assigning custom badges (shown client_tags).
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<BadgeColor>("amber");
  const [editing, setEditing] = useState<{ id: string; label: PlanWords; color: BadgeColor } | null>(null);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [pickingEmail, setPickingEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const customBadges = types.tags.filter((tag) => tag.shown);
  const sizeOf = (tag: ClientTag) => types.sizes.get(tag.id) ?? 0;

  const addBadge = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      const { tag, promoted } = await createOrShowBadge(types.tags, { name, color: newColor, language });
      const nextTags = promoted
        ? types.tags.map((item) => (item.id === tag.id ? tag : item))
        : [...types.tags, tag].sort((a, b) => a.name.localeCompare(b.name));
      onTypes({ ...types, tags: nextTags });
      setNewName("");
      setAdding(false);
      setAssigning(tag.id);
      toast({ text: cu.created });
    } catch (error) {
      toast({ text: error instanceof DuplicateBadgeError || isDuplicate(error) ? t.tagExists : content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const saveCustomEdit = async (tag: ClientTag) => {
    if (!editing || editing.id !== tag.id) return;
    if (!editing.label.en.trim()) return;
    setBusy(true);
    try {
      await saveTagBadge(tag.id, { shown: true, color: editing.color, label: editing.label });
      onTypes({
        ...types,
        tags: types.tags.map((item) => (item.id === tag.id ? { ...item, shown: true, color: editing.color, label: editing.label } : item)),
      });
      setEditing(null);
      toast({ text: cu.updated });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  // Removing a custom badge hides it (shown = false); the tag and its people stay (manage them in Tags).
  const removeBadge = async (tag: ClientTag) => {
    setBusy(true);
    try {
      await saveTagBadge(tag.id, { shown: false, color: tag.color ?? "amber", label: tag.label ?? null });
      if (assigning === tag.id) setAssigning(null);
      if (editing?.id === tag.id) setEditing(null);
      onTypes({ ...types, tags: types.tags.map((item) => (item.id === tag.id ? { ...item, shown: false } : item)) });
      toast({ text: cu.removed });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  /** Assigns or unassigns a client on a custom badge immediately. */
  const pick = async (tag: ClientTag, email: string, on: boolean): Promise<boolean> => {
    setPickingEmail(email);
    try {
      if (on) await tagClient(tag.id, email);
      else await untagClient(tag.id, email);
      const ids = types.members.get(email) ?? [];
      onTypes({
        ...types,
        sizes: new Map(types.sizes).set(tag.id, Math.max(0, sizeOf(tag) + (on ? 1 : -1))),
        members: new Map(types.members).set(email, on ? [...ids, tag.id] : ids.filter((id) => id !== tag.id)),
      });
      onMembershipChange?.(tag.id, email, on);
      return true;
    } catch {
      toast({ text: content.common.error, tone: "error" });
      return false;
    } finally {
      setPickingEmail(null);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([loadBadgeSettings(), loadGrantedBadgesByKind().catch(() => EMPTY_GRANTS)]).then(
      ([rows, grants]) => {
        if (!active) return;
        setSettings(rows);
        setGrantedByKind(grants);
      },
      () => active && setSettings([]),
    );
    return () => {
      active = false;
    };
  }, []);

  /** Grants or clears a manual override for one built-in badge kind. */
  const pickKind = async (kind: BadgeKind, email: string, on: boolean) => {
    const lower = email.toLowerCase();
    setPickingEmail(email);
    try {
      await setClientBadge(lower, kind, on ? true : null);
      setGrantedByKind((current) => {
        const nextSet = new Set(current[kind]);
        if (on) nextSet.add(lower);
        else nextSet.delete(lower);
        return { ...current, [kind]: nextSet };
      });
      if (kind === "loyal") onLoyalChange?.();
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setPickingEmail(null);
    }
  };

  const update = (kind: BadgeKind, change: Partial<BadgeSetting>) =>
    setSettings((current) => current?.map((item) => (item.kind === kind ? { ...item, ...change } : item)) ?? null);

  const save = async (setting: BadgeSetting) => {
    setSaving(setting.kind);
    try {
      await saveBadgeSetting(setting.kind, { enabled: setting.enabled, name: setting.name, color: setting.color, threshold: setting.threshold });
      toast({ text: b.saved });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(null);
    }
  };

  const trigger = (
    <Button variant={open ? "secondary" : "ghost"} className="h-9 px-3" aria-expanded={open} onClick={toggleOpen}>
      <Award className="size-4" aria-hidden />
      {b.title}
      <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
    </Button>
  );

  if (render === "trigger") return trigger;

  return (
    <div className={render === "panel" ? "w-full" : undefined}>
      {render === "all" ? trigger : null}
      <AnimatePresence initial={false}>
        {open ? (
          <m.section initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-label={b.title} className={cn("rounded-3xl border border-border bg-surface p-5 sm:p-6", render === "all" && "mt-2")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="max-w-prose text-sm text-muted">{b.text}</p>
              <Segmented label={b.name} value={language} onChange={setLanguage} options={i18nConfig.locales.map((locale) => ({ value: locale, label: content.booking.languages[locale] }))} />
            </div>
            {!settings ? (
              <p className="mt-5 text-sm text-muted">{b.loading}</p>
            ) : (
              <ul className="mt-5 space-y-3">
                {settings.map((setting) => {
                  const kind = b.kinds[setting.kind];
                  const kindName = planWordsIn(setting.name, language) || kind.name;
                  const granted = grantedByKind[setting.kind];
                  const isAssigningKind = assigningKind === setting.kind;
                  return (
                    <li key={setting.kind} className="rounded-2xl border border-border bg-bg p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", BADGE_CLASS[setting.color], !setting.enabled && "opacity-50")}>
                            <Award className="size-3.5" aria-hidden />
                            {kindName}
                          </span>
                          {granted.size > 0 ? (
                            <span className="text-xs text-muted">
                              {granted.size === 1 ? t.membersOne : fillTemplate(t.members, { count: granted.size.toLocaleString("en-IN") })}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <Button
                            variant={isAssigningKind ? "secondary" : "ghost"}
                            className="h-9 px-3 text-xs sm:text-sm"
                            aria-expanded={isAssigningKind}
                            onClick={() => setAssigningKind(isAssigningKind ? null : setting.kind)}
                          >
                            <Users className="size-4" aria-hidden />
                            {cu.assign}
                          </Button>
                          <Switch checked={setting.enabled} onChange={(enabled) => update(setting.kind, { enabled })} label={b.on} />
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-muted">{kind.hint}</p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className={labelClass} htmlFor={`badge-name-${setting.kind}`}>
                            {b.name}
                          </label>
                          <input
                            id={`badge-name-${setting.kind}`}
                            value={language === "en" ? setting.name.en : (setting.name[language] ?? "")}
                            onChange={(event) => update(setting.kind, { name: updateBadgeWords(setting.name, kind.name, language, event.target.value) })}
                            placeholder={kind.name}
                            maxLength={40}
                            className={fieldClass}
                          />
                        </div>
                        {setting.threshold !== null ? (
                          <div>
                            <label className={labelClass} htmlFor={`badge-threshold-${setting.kind}`}>
                              {setting.kind === "longterm" ? b.thresholdMonths : b.threshold}
                            </label>
                            <input
                              id={`badge-threshold-${setting.kind}`}
                              inputMode="numeric"
                              value={setting.threshold ? String(setting.threshold) : ""}
                              onChange={(event) => update(setting.kind, { threshold: Number(event.target.value.replace(/\D/g, "").slice(0, 4)) || 1 })}
                              className={cn(fieldClass, "w-28 tabular-nums")}
                            />
                          </div>
                        ) : null}
                      </div>
                      <div className="mt-3">
                        <p className={labelClass}>{b.colour}</p>
                        <div className="mt-1.5">
                          <BadgeColorPicker value={setting.color} onChange={(color) => update(setting.kind, { color })} labels={b.colours} />
                        </div>
                      </div>
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void save(setting)}
                          disabled={saving === setting.kind || !setting.name.en.trim()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                        >
                          {saving === setting.kind ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                          {content.common.save}
                        </button>
                      </div>
                      {isAssigningKind ? (
                        <div className="mt-3 border-t border-border pt-3">
                          <p className="mb-1 text-xs font-semibold text-accent-ink">
                            {fillTemplate(cu.whoHas, { badge: kindName, count: granted.size.toLocaleString("en-IN") })}
                          </p>
                          <p className="mb-2 text-xs text-muted">{b.manualHint}</p>
                          <ClientPicker
                            picked={granted}
                            onPick={(email, on) => void pickKind(setting.kind, email, on)}
                            blockSaidNo={false}
                            saving={pickingEmail}
                            labels={content.campaigns.editor.picker}
                          />
                          <p className="mt-1.5 text-xs text-muted">{t.savesAtOnce}</p>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-6 border-t border-border pt-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-fg">{cu.title}</p>
                  <p className="mt-0.5 max-w-prose text-sm text-muted">{cu.text}</p>
                </div>
                {!adding ? (
                  <Button variant="secondary" className="h-9 shrink-0 px-4" onClick={() => setAdding(true)}>
                    <Plus className="size-4" aria-hidden />
                    {cu.add}
                  </Button>
                ) : null}
              </div>

              {customBadges.length > 0 ? (
                <ul className="mt-4 space-y-3">
                  {customBadges.map((tag) => {
                    const size = sizeOf(tag);
                    const isAssigning = assigning === tag.id;
                    const isEditing = editing?.id === tag.id;
                    const display = planWordsIn(tag.label, language) || tag.name;
                    return (
                      <li key={tag.id} className="rounded-2xl border border-border bg-bg p-3.5 sm:p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", BADGE_CLASS[tag.color ?? "amber"])}>
                              <Award className="size-3.5" aria-hidden />
                              {display}
                            </span>
                            <span className="text-xs text-muted">
                              {size === 1 ? t.membersOne : fillTemplate(t.members, { count: size.toLocaleString("en-IN") })}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant={isAssigning ? "secondary" : "ghost"}
                              className="h-9 px-3 text-xs sm:text-sm"
                              aria-expanded={isAssigning}
                              onClick={() => {
                                setAssigning(isAssigning ? null : tag.id);
                                setEditing(null);
                              }}
                            >
                              <Users className="size-4" aria-hidden />
                              {cu.assign}
                            </Button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) setEditing(null);
                                else {
                                  setEditing({ id: tag.id, label: tag.label ?? { en: tag.name }, color: tag.color ?? "amber" });
                                  setAssigning(null);
                                }
                              }}
                              aria-label={fillTemplate(cu.edit, { badge: display })}
                              aria-expanded={isEditing}
                              className={cn("grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg", isEditing && "bg-subtle text-fg")}
                            >
                              <PencilLine className="size-4" aria-hidden />
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeBadge(tag)}
                              disabled={busy}
                              aria-label={`${cu.remove}: ${display}`}
                              className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700"
                            >
                              <X className="size-4" aria-hidden />
                            </button>
                          </div>
                        </div>

                        {isEditing && editing ? (
                          <div className="mt-3 space-y-3 border-t border-border pt-3">
                            <div>
                              <label className={labelClass} htmlFor={`custom-badge-name-${tag.id}`}>
                                {b.name}
                              </label>
                              <input
                                id={`custom-badge-name-${tag.id}`}
                                value={language === "en" ? editing.label.en : (editing.label[language] ?? "")}
                                onChange={(event) => setEditing({ ...editing, label: updateBadgeWords(editing.label, tag.name, language, event.target.value) })}
                                placeholder={editing.label.en || tag.name}
                                maxLength={40}
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <p className={labelClass}>{b.colour}</p>
                              <div className="mt-1.5">
                                <BadgeColorPicker value={editing.color} onChange={(color) => setEditing({ ...editing, color })} labels={b.colours} />
                              </div>
                            </div>
                            <div className="flex flex-wrap justify-end gap-2">
                              <Button variant="ghost" className="h-9 px-3" onClick={() => setEditing(null)}>
                                {content.common.discard}
                              </Button>
                              <Button className="h-9 px-4" disabled={busy || !editing.label.en.trim()} onClick={() => void saveCustomEdit(tag)}>
                                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                                {cu.save}
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        {isAssigning ? (
                          <div className="mt-3 border-t border-border pt-3">
                            <p className="mb-2 text-xs font-semibold text-accent-ink">
                              {fillTemplate(cu.whoHas, { badge: display, count: size.toLocaleString("en-IN") })}
                            </p>
                            <ClientPicker tag={tag.id} onPick={(email, on) => pick(tag, email, on)} blockSaidNo={false} saving={pickingEmail} labels={content.campaigns.editor.picker} />
                            <p className="mt-1.5 text-xs text-muted">{t.savesAtOnce}</p>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : !adding ? (
                <p className="mt-3 text-sm text-muted">{cu.empty}</p>
              ) : null}

              <AnimatePresence initial={false}>
                {adding ? (
                  <m.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl border border-border bg-bg p-4">
                    <label className={labelClass} htmlFor="new-badge-name">
                      {cu.name}
                    </label>
                    <input id="new-badge-name" value={newName} onChange={(event) => setNewName(event.target.value.slice(0, 40))} maxLength={40} placeholder={cu.name} className={fieldClass} />
                    <p className={cn(labelClass, "mt-3")}>{b.colour}</p>
                    <div className="mt-1.5">
                      <BadgeColorPicker value={newColor} onChange={setNewColor} labels={b.colours} />
                    </div>
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <Button
                        variant="ghost"
                        className="h-9 px-3"
                        onClick={() => {
                          setAdding(false);
                          setNewName("");
                        }}
                      >
                        {content.common.discard}
                      </Button>
                      <Button className="h-9 px-4" disabled={busy || !newName.trim()} onClick={() => void addBadge()}>
                        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                        {busy ? cu.creating : cu.create}
                      </Button>
                    </div>
                  </m.div>
                ) : null}
              </AnimatePresence>

              <p className="mt-3 text-xs text-muted">{cu.assignHint}</p>
            </div>
          </m.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
