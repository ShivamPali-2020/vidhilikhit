"use client";

import { Lock, Loader2, Trash2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { addTeamNote, deleteTeamNote, loadTeamNotes } from "@/lib/dashboard/notes-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import type { TeamNote } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type TeamNotesProps = {
  clientEmail: string;
  /** On a booking's page: its notes only, and new ones are about it. */
  booking?: { id: string; reference: string };
  /** On a client's page: which booking each note is about. */
  references?: Map<string, string>;
};

/**
 * The team's private notes about a client (on their page: all of them, each
 * marked with its booking) or one booking. Newest first; add and delete.
 * Clients never see them.
 */
export function TeamNotes({ clientEmail, booking, references }: TeamNotesProps) {
  const { content } = useDashboard();
  const n = content.notes.team;
  const toast = useToast();
  const [notes, setNotes] = useState<TeamNote[] | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const bookingId = booking?.id;
  useEffect(() => {
    let active = true;
    loadTeamNotes(bookingId ? { bookingId } : { email: clientEmail }).then(
      (list) => active && setNotes(list),
      () => active && setNotes([]),
    );
    return () => {
      active = false;
    };
  }, [clientEmail, bookingId]);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setSaving(true);
    try {
      const note = await addTeamNote({ clientEmail, bookingId: booking?.id ?? null, body: draft });
      setNotes([note, ...(notes ?? [])]);
      setDraft("");
      toast({ text: n.added });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (note: TeamNote) => {
    setNotes((notes ?? []).filter((item) => item.id !== note.id));
    try {
      await deleteTeamNote(note.id);
      toast({ text: n.deleted });
    } catch {
      setNotes(notes);
      toast({ text: content.common.error, tone: "error" });
    }
  };

  return (
    <Panel title={n.title} text={n.text} actions={<Lock className="size-4 text-muted" aria-hidden />}>
      <form onSubmit={add} className="space-y-2">
        <textarea
          value={draft}
          rows={2}
          maxLength={4000}
          aria-label={n.title}
          placeholder={n.placeholder}
          onChange={(event) => setDraft(event.target.value)}
          className="w-full resize-y rounded-2xl border border-border bg-bg px-3.5 py-2.5 text-base leading-relaxed text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
        />
        {draft.trim() ? (
          <Button type="submit" className="h-9 px-4" disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {n.add}
          </Button>
        ) : null}
      </form>
      {notes === null ? null : notes.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{n.empty}</p>
      ) : (
        <ul className="mt-4 space-y-2">
          <AnimatePresence initial={false}>
            {notes.map((note) => {
              const reference = note.bookingId && !booking ? references?.get(note.bookingId) : undefined;
              return (
                <m.li
                  key={note.id}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 20, transition: { duration: 0.15 } }}
                  transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
                  className="group rounded-2xl bg-subtle/70 px-3.5 py-2.5"
                >
                  <p className="whitespace-pre-line text-sm text-fg [overflow-wrap:anywhere]">{note.body}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="min-w-0 flex-1 text-xs text-muted">
                      {formatDateTime(note.createdAt, "en", IST)}
                      {reference ? ` · ${fillTemplate(n.aboutBooking, { reference })}` : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => remove(note)}
                      aria-label={n.delete}
                      title={n.delete}
                      className="grid size-7 shrink-0 place-items-center rounded-full text-muted opacity-60 transition hover:bg-rose-600/10 hover:text-rose-700 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover:opacity-100 dark:hover:text-rose-300"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </Panel>
  );
}
