"use client";

import { Award, Loader2, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { LOYAL_SESSIONS, loyaltyOf } from "@/lib/clients/loyalty";
import { createTag, isDuplicate, loadClientTypes, setLoyalty, tagClient, untagClient } from "@/lib/dashboard/client-types-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, ClientTypes as Types } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type Labels = DashboardContent["clients"]["types"];

/** "Loyal" and up to `max` tags, then "+N": on the Clients list and anywhere a client shows. */
export function ClientTypeBadges({ loyal, tags, labels, max = 2 }: { loyal: boolean; tags: readonly ClientTag[]; labels: Labels; max?: number }) {
  if (!loyal && tags.length === 0) return null;
  return (
    <>
      {loyal ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-gold/20 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
          <Award className="size-3" aria-hidden />
          {labels.loyal}
        </span>
      ) : null}
      {tags.slice(0, max).map((tag) => (
        <span key={tag.id} className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">
          {tag.name}
        </span>
      ))}
      {tags.length > max ? <span className="shrink-0 text-[11px] font-semibold text-muted">{fillTemplate(labels.more, { count: tags.length - max })}</span> : null}
    </>
  );
}

/**
 * A client's type, on their page: Loyal (by their sessions held, or an
 * owner's choice) and their tags. Owners mark or remove Loyal (or put it back
 * to the count), add tags (an existing one, or a new one) and remove them;
 * the team only sees them.
 */
export function ClientTypes({ email, name, sessions }: { email: string; name: string; sessions: number }) {
  const { content, isOwner } = useDashboard();
  const t = content.clients.types;
  const toast = useToast();
  const ids = { pick: useId(), name: useId() };
  const [types, setTypes] = useState<Types | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    let active = true;
    loadClientTypes().then(
      (found) => active && setTypes(found),
      () => active && setTypes({ tags: [], members: new Map(), loyalty: new Map() }),
    );
    return () => {
      active = false;
    };
  }, [email]);

  if (!types) return null;

  const override = types.loyalty.get(email);
  const loyalty = loyaltyOf(sessions, override);
  const mine = types.members.get(email) ?? [];
  const tags = types.tags.filter((tag) => mine.includes(tag.id));
  const others = types.tags.filter((tag) => !mine.includes(tag.id));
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
      toast({ text: isDuplicate(error) ? t.tagExists : content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const loyal = (next: boolean | null) =>
    run(
      async () => {
        await setLoyalty(email, next);
        const loyaltyMap = new Map(types.loyalty);
        if (next === null) loyaltyMap.delete(email);
        else loyaltyMap.set(email, next);
        setTypes({ ...types, loyalty: loyaltyMap });
      },
      fillTemplate(next === null ? t.countSaved : next ? t.loyalSaved : t.notLoyalSaved, { name }),
    );

  const setMine = (next: string[], tagList = types.tags) => setTypes({ ...types, tags: tagList, members: new Map(types.members).set(email, next) });

  const add = (tag: ClientTag) =>
    run(async () => {
      await tagClient(tag.id, email);
      setMine([...mine, tag.id]);
    }, fillTemplate(t.tagged, { tag: tag.name }));

  const addNew = () =>
    run(async () => {
      const tag = await createTag(newName);
      await tagClient(tag.id, email);
      setMine([...mine, tag.id], [...types.tags, tag].sort((a, b) => a.name.localeCompare(b.name)));
      setAdding(false);
      setNewName("");
    }, fillTemplate(t.tagged, { tag: newName.trim() }));

  const remove = (tag: ClientTag) =>
    run(async () => {
      await untagClient(tag.id, email);
      setMine(mine.filter((id) => id !== tag.id));
    }, fillTemplate(t.untagged, { tag: tag.name }));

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

      <div className="mt-5 border-t border-border pt-4">
        <p className="text-sm font-semibold text-fg">{t.tags}</p>
        {tags.length === 0 ? <p className="mt-1 text-sm text-muted">{t.noTags}</p> : null}
        <ul className="mt-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag.id} className={cn("inline-flex items-center gap-1 rounded-full bg-subtle py-1 text-xs font-semibold text-fg", isOwner ? "pl-3 pr-1" : "px-3")}>
              {tag.name}
              {isOwner ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void remove(tag)}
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
          adding ? (
            <form
              className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (newName.trim()) void addNew();
              }}
            >
              <label htmlFor={ids.name} className="sr-only">
                {t.newTagName}
              </label>
              <input id={ids.name} autoFocus value={newName} maxLength={40} onChange={(event) => setNewName(event.target.value)} placeholder={t.newTagName} className={cn(fieldClass, "h-10 max-w-56 flex-1")} />
              <Button type="submit" className="h-10 px-4" disabled={busy || !newName.trim()}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {t.create}
              </Button>
              <Button variant="ghost" className="h-10 px-3" onClick={() => setAdding(false)}>
                {t.cancel}
              </Button>
            </form>
          ) : (
            <div className="mt-3">
              <label htmlFor={ids.pick} className="sr-only">
                {t.addTag}
              </label>
              <select
                id={ids.pick}
                value=""
                disabled={busy}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "new") setAdding(true);
                  else {
                    const tag = others.find((item) => item.id === value);
                    if (tag) void add(tag);
                  }
                }}
                className={cn(fieldClass, "h-10 max-w-64")}
              >
                <option value="" disabled>
                  {t.addTag}
                </option>
                {others.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.name}
                  </option>
                ))}
                <option value="new">{t.newTag}</option>
              </select>
            </div>
          )
        ) : null}
      </div>
    </Panel>
  );
}
