"use client";

import { Check, PencilLine, Tags, Trash2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { deleteTag, isDuplicate, renameTag } from "@/lib/dashboard/client-types-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, ClientTypes } from "@/types";
import { useDashboard } from "../DashboardShell";
import { useToast } from "../ui/Toaster";

/**
 * Owners, on the Clients page: **Tags (N)** opens the list of tags with how
 * many clients have each, to rename or remove one (asked first; it comes off
 * every client, and campaigns to it go to nobody). Tags are added on a
 * client's page.
 */
export function TagsManager({ types, onChange }: { types: ClientTypes; onChange: (next: ClientTypes) => void }) {
  const { content } = useDashboard();
  const t = content.clients.types;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<ClientTag | null>(null);
  const [busy, setBusy] = useState(false);

  const count = (tag: ClientTag) => [...types.members.values()].filter((ids) => ids.includes(tag.id)).length;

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

  return (
    <div>
      <Button variant="ghost" className="h-9 px-3" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Tags className="size-4" aria-hidden />
        {fillTemplate(t.manage, { count: types.tags.length })}
      </Button>
      <AnimatePresence initial={false}>
        {open ? (
          <m.section
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            aria-label={t.manageTitle}
            className="mt-2 rounded-3xl border border-border bg-surface p-5"
          >
            <p className="font-display text-lg font-semibold text-fg">{t.manageTitle}</p>
            <p className="mt-1 text-sm text-muted">{types.tags.length === 0 ? t.manageEmpty : t.manageText}</p>
            <ul className="mt-3 divide-y divide-border">
              {types.tags.map((tag) => {
                const members = count(tag);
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
                          <span className="block text-xs text-muted">{members === 1 ? t.membersOne : fillTemplate(t.members, { count: members })}</span>
                        </span>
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
