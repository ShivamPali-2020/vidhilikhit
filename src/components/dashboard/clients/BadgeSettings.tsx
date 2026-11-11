"use client";

import { Award, Check, ChevronDown, Loader2, Plus, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { i18nConfig } from "@/config/i18n.config";
import { BADGE_CLASS, type BadgeColor, type BadgeKind, type BadgeSetting } from "@/lib/clients/badges";
import { loadBadgeSettings, saveBadgeSetting, saveTagBadge } from "@/lib/dashboard/badges-data";
import { createTag } from "@/lib/dashboard/client-types-data";
import { planWordsIn } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, ClientTypes, Locale, PlanWords } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Segmented, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";

const COLORS: BadgeColor[] = ["gold", "indigo", "emerald", "violet", "rose", "sky", "amber"];

/**
 * The loyalty badges' settings (owners, on the Clients page): each automatic
 * badge's name in each language, colour, threshold (sessions, or months for
 * Long-term) and whether it's on. Saved straight to Supabase; clients see the
 * change on their account at once (no publish). Collapsed behind a "Loyalty
 * badges" disclosure (like Tags), since it's a once-in-a-while setting.
 */
export function BadgeSettings({ types, onTypes }: { types: ClientTypes; onTypes: (types: ClientTypes) => void }) {
  const { content } = useDashboard();
  const b = content.clients.badges;
  const cu = b.custom;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<BadgeSetting[] | null>(null);
  const [language, setLanguage] = useState<Locale>("en");
  const [saving, setSaving] = useState<BadgeKind | null>(null);
  // Adding a custom badge (a shown tag).
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<BadgeColor>("amber");
  const [busy, setBusy] = useState(false);

  const customBadges = types.tags.filter((tag) => tag.shown);

  const addBadge = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      const tag = await createTag(name);
      await saveTagBadge(tag.id, { shown: true, color: newColor, label: { en: name } });
      onTypes({ ...types, tags: [...types.tags, { ...tag, shown: true, color: newColor, label: { en: name } }] });
      setNewName("");
      setAdding(false);
      toast({ text: cu.created });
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
      onTypes({ ...types, tags: types.tags.map((item) => (item.id === tag.id ? { ...item, shown: false } : item)) });
      toast({ text: cu.removed });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    loadBadgeSettings().then(
      (rows) => active && setSettings(rows),
      () => active && setSettings([]),
    );
    return () => {
      active = false;
    };
  }, []);

  const update = (kind: BadgeKind, change: Partial<BadgeSetting>) => setSettings((current) => current?.map((item) => (item.kind === kind ? { ...item, ...change } : item)) ?? null);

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

  const setName = (kind: BadgeKind, name: PlanWords, value: string): PlanWords => {
    if (language === "en") return { ...name, en: value.slice(0, 40) };
    const next = { ...name };
    if (value.trim()) next[language] = value.slice(0, 40);
    else delete next[language];
    return next;
  };

  return (
    <div>
      <Button variant="ghost" className="h-9 px-3" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Award className="size-4" aria-hidden />
        {b.title}
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </Button>
      <AnimatePresence initial={false}>
        {open ? (
          <m.section initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-label={b.title} className="mt-2 rounded-3xl border border-border bg-surface p-5 sm:p-6">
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
          return (
            <li key={setting.kind} className="rounded-2xl border border-border bg-bg p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", BADGE_CLASS[setting.color], !setting.enabled && "opacity-50")}>
                  <Award className="size-3.5" aria-hidden />
                  {planWordsIn(setting.name, language) || kind.name}
                </span>
                <Switch checked={setting.enabled} onChange={(enabled) => update(setting.kind, { enabled })} label={b.on} />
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
                    onChange={(event) => update(setting.kind, { name: setName(setting.kind, setting.name, event.target.value) })}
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
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={b.colours[color]}
                      aria-pressed={setting.color === color}
                      onClick={() => update(setting.kind, { color })}
                      className={cn("grid size-8 place-items-center rounded-full ring-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-accent", BADGE_CLASS[color], setting.color === color ? "ring-fg" : "ring-transparent")}
                    >
                      {setting.color === color ? <Check className="size-4" aria-hidden /> : null}
                    </button>
                  ))}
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
                <ul className="mt-3 flex flex-wrap gap-2">
                  {customBadges.map((tag) => (
                    <li key={tag.id} className={cn("inline-flex items-center gap-1.5 rounded-full py-1 pl-3 pr-1.5 text-sm font-semibold", BADGE_CLASS[tag.color ?? "amber"])}>
                      <Award className="size-3.5" aria-hidden />
                      {planWordsIn(tag.label, language) || tag.name}
                      <button
                        type="button"
                        onClick={() => void removeBadge(tag)}
                        disabled={busy}
                        aria-label={cu.remove}
                        className="grid size-5 place-items-center rounded-full transition-colors hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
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
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          aria-label={b.colours[color]}
                          aria-pressed={newColor === color}
                          onClick={() => setNewColor(color)}
                          className={cn("grid size-8 place-items-center rounded-full ring-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-accent", BADGE_CLASS[color], newColor === color ? "ring-fg" : "ring-transparent")}
                        >
                          {newColor === color ? <Check className="size-4" aria-hidden /> : null}
                        </button>
                      ))}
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
