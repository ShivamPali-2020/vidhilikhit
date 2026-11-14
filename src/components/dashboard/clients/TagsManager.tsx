"use client";

import { Award, Check, ChevronDown, Loader2, PencilLine, Plus, Tags, Trash2, Users } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { createTag, deleteTag, isDuplicate, renameTag, tagClient, untagClient } from "@/lib/dashboard/client-types-data";
import { saveTagBadge } from "@/lib/dashboard/badges-data";
import { BADGE_CLASS, type BadgeColor } from "@/lib/clients/badges";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, ClientTypes } from "@/types";
import { ClientPicker } from "../campaigns/ClientPicker";
import { useDashboard } from "../DashboardShell";
import { useToast } from "../ui/Toaster";
import { BADGE_COLORS } from "./BadgeColorPicker";

type TagsManagerProps = {
  types: ClientTypes;
  onChange: (next: ClientTypes) => void;
  /** Syncs the Clients list rows immediately when a client is tagged or untagged. */
  onMembershipChange?: (tagId: string, email: string, on: boolean) => void;
  open?: boolean;
  onToggle?: () => void;
  render?: "trigger" | "panel" | "all";
};

/**
 * Owners, on the Clients page: **Tags (N)** opens the tags. Make one (a name;
 * the same name in other capitals is refused), tick who's in each (the
 * client picker, saved at once), rename, or remove one (asked first; it
 * comes off every client, and campaigns to it go to nobody). Tags can also
 * be added on a client's page and in a campaign.
 */
export function TagsManager({ types, onChange, onMembershipChange, open: controlledOpen, onToggle, render = "all" }: TagsManagerProps) {
  const { content } = useDashboard();
  const t = content.clients.types;
  const toast = useToast();
  const newId = useId();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const toggleOpen = onToggle ?? (() => setInternalOpen((current) => !current));
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const setBadge = async (tag: { id: string; shown?: boolean; color?: BadgeColor; label?: { en: string; hi?: string; mr?: string } | null }, change: { shown?: boolean; color?: BadgeColor }) => {
    const shown = change.shown ?? tag.shown ?? false;
    const color = change.color ?? tag.color ?? "amber";
    onChange({ ...types, tags: types.tags.map((item) => (item.id === tag.id ? { ...item, shown, color } : item)) });
    try {
      await saveTagBadge(tag.id, { shown, color, label: tag.label ?? null });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    }
  };
  const [removing, setRemoving] = useState<ClientTag | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");
  /** The tag whose clients are shown, and the client being saved into or out of it. */
  const [members, setMembers] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const sizeOf = (tag: ClientTag) => types.sizes.get(tag.id) ?? 0;

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      const tag = await createTag(name);
      onChange({ ...types, tags: [...types.tags, tag].sort((a, b) => a.name.localeCompare(b.name)) });
      setNewName("");
      setMembers(tag.id);
      toast({ text: fillTemplate(t.made, { tag: tag.name }) });
    } catch (error) {
      toast({ text: isDuplicate(error) ? t.tagExists : content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  /** Puts a client in a tag or takes them out, saved at once; false when it didn't save. */
  const pick = async (tag: ClientTag, email: string, on: boolean): Promise<boolean> => {
    setSaving(email);
    try {
      if (on) await tagClient(tag.id, email);
      else await untagClient(tag.id, email);
      const ids = types.members.get(email) ?? [];
      onChange({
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
      setSaving(null);
    }
  };

  const rename = async () => {
    if (!editing?.name.trim()) return;
    setBusy(true);
    try {
      await renameTag(editing.id, editing.name);
      onChange({ ...types, tags: types.tags.map((tag) => (tag.id === editing.id ? { ...tag, name: editing.name.trim() } : tag)).sort((a, b) => a.name.localeCompare(b.name)) });
      setEditing(null);
      toast({ text: t.renamed });
    } catch (error) {
      toast({ text: isDuplicate(error) ? t.tagExists : content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (tag: ClientTag) => {
    setBusy(true);
    try {
      await deleteTag(tag.id);
      const members = new Map([...types.members].map(([email, ids]) => [email, ids.filter((id) => id !== tag.id)]));
      onChange({ ...types, tags: types.tags.filter((item) => item.id !== tag.id), members });
      setRemoving(null);
      toast({ text: t.deleted });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const trigger = (
    <Button variant={open ? "secondary" : "ghost"} className="h-9 px-3" aria-expanded={open} onClick={toggleOpen}>
      <Tags className="size-4" aria-hidden />
      {fillTemplate(t.manage, { count: types.tags.length })}
      <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
    </Button>
  );

  if (render === "trigger") return trigger;

  return (
    <div className={render === "panel" ? "w-full" : undefined}>
      {render === "all" ? trigger : null}
      <AnimatePresence initial={false}>
        {open ? (
          <m.section
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            aria-label={t.manageTitle}
            className={cn("rounded-3xl border border-border bg-surface p-5", render === "all" && "mt-2")}
          >
            <p className="font-display text-lg font-semibold text-fg">{t.manageTitle}</p>
            <p className="mt-1 text-sm text-muted">{types.tags.length === 0 ? t.manageEmpty : t.manageText}</p>
            <form
              className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void create();
              }}
            >
              <label htmlFor={newId} className="sr-only">
                {t.newTagName}
              </label>
              <input
                id={newId}
                value={newName}
                maxLength={40}
                onChange={(event) => setNewName(event.target.value)}
                placeholder={t.newPlaceholder}
                className={cn(fieldClass, "mt-0 max-w-64 flex-1 basis-40 py-0 [&:not(textarea)]:h-10")}
              />
              <Button type="submit" className="h-10 px-4" disabled={busy || !newName.trim()}>
                {busy && newName.trim() ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                {t.create}
              </Button>
            </form>
            <ul className="mt-3 divide-y divide-border">
              {types.tags.map((tag) => {
                const size = sizeOf(tag);
                const shown = members === tag.id;
                return (
                  <li key={tag.id} className="py-2.5">
                    {editing?.id === tag.id ? (
                      <form
                        className="flex flex-wrap items-center gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void rename();
                        }}
                      >
                        <input
                          autoFocus
                          aria-label={fillTemplate(t.rename, { tag: tag.name })}
                          value={editing.name}
                          maxLength={40}
                          onChange={(event) => setEditing({ id: tag.id, name: event.target.value })}
                          className={cn(fieldClass, "h-10 max-w-64 flex-1")}
                        />
                        <Button type="submit" className="h-10 px-4" disabled={busy || !editing.name.trim()}>
                          <Check className="size-4" aria-hidden />
                          {t.save}
                        </Button>
                        <Button variant="ghost" className="h-10 px-3" onClick={() => setEditing(null)}>
                          {t.cancel}
                        </Button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{tag.name}</span>
                          <span className="block text-xs text-muted">{size === 1 ? t.membersOne : fillTemplate(t.members, { count: size.toLocaleString("en-IN") })}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setMembers(shown ? null : tag.id)}
                          aria-expanded={shown}
                          aria-label={fillTemplate(t.whoIn, { tag: tag.name, count: size.toLocaleString("en-IN") })}
                          className={cn("grid size-9 place-items-center rounded-full hover:bg-subtle hover:text-fg", shown ? "bg-subtle text-fg" : "text-muted")}
                        >
                          <Users className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => void setBadge(tag, { shown: !tag.shown })}
                          aria-pressed={Boolean(tag.shown)}
                          aria-label={content.clients.badges.tagBadge}
                          title={content.clients.badges.tagBadge}
                          className={cn("grid size-9 place-items-center rounded-full", tag.shown ? BADGE_CLASS[tag.color ?? "amber"] : "text-muted hover:bg-subtle hover:text-fg")}
                        >
                          <Award className="size-4" aria-hidden />
                        </button>
                        {tag.shown ? (
                          <button
                            type="button"
                            onClick={() => void setBadge(tag, { color: BADGE_COLORS[(BADGE_COLORS.indexOf(tag.color ?? "amber") + 1) % BADGE_COLORS.length] })}
                            aria-label={content.clients.badges.tagColour}
                            title={content.clients.badges.tagColour}
                            className={cn("size-6 shrink-0 rounded-full ring-2 ring-border", BADGE_CLASS[tag.color ?? "amber"])}
                          />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setEditing({ id: tag.id, name: tag.name })}
                          aria-label={fillTemplate(t.rename, { tag: tag.name })}
                          className="grid size-9 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg"
                        >
                          <PencilLine className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoving(tag)}
                          aria-label={fillTemplate(t.delete, { tag: tag.name })}
                          className="grid size-9 place-items-center rounded-full text-muted hover:bg-rose-600/10 hover:text-rose-700"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    )}
                    {shown ? (
                      <div className="mt-2">
                        <button type="button" onClick={() => setMembers(null)} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline">
                          {fillTemplate(t.whoIn, { tag: tag.name, count: size.toLocaleString("en-IN") })}
                          <ChevronDown className="size-4 rotate-180" aria-hidden />
                        </button>
                        <ClientPicker tag={tag.id} onPick={(email, on) => pick(tag, email, on)} blockSaidNo={false} saving={saving} labels={content.campaigns.editor.picker} />
                        <p className="mt-1.5 text-xs text-muted">{t.savesAtOnce}</p>
                      </div>
                    ) : null}
                    {removing?.id === tag.id ? (
                      <div role="alertdialog" aria-label={fillTemplate(t.deleteConfirm, { tag: tag.name })} className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-rose-600/[0.07] p-3 pl-4">
                        <p className="min-w-0 flex-1 basis-48 text-sm text-fg">{fillTemplate(t.deleteConfirm, { tag: tag.name })}</p>
                        <Button variant="ghost" className="h-9 px-3" onClick={() => setRemoving(null)}>
                          {t.keep}
                        </Button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void remove(tag)}
                          className="inline-flex h-9 items-center rounded-full bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          {t.yesDelete}
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </m.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
