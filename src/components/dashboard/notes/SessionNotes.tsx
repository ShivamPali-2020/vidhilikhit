"use client";

import { FileImage, FileText, Loader2, Mail, MailCheck, Send, Trash2, UploadCloud } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { ApiError, api } from "@/lib/api/client";
import { loadSessionNote, saveSessionNote } from "@/lib/dashboard/notes-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { attachmentProblem, NOTE_FILE_TYPES, NOTE_FILES_MAX_BYTES, NOTE_FILES_MAX_COUNT, sizeLabel, type AttachmentProblem } from "@/lib/notes/attachments";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking, SentFile, WritingLanguage } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { NoteField } from "./NoteField";

/** What a session note may hold (the database refuses more). */
const MAX_NOTE = 8000;
const MAX_LABEL = sizeLabel(NOTE_FILES_MAX_BYTES);

/** The same file picked twice is attached once. */
const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * What Siddhesh shares with the client after their session: a note (remedies,
 * what to remember), saved for their account page, and files (PDFs,
 * pictures), dropped in or picked. **Email the client** sends the note with
 * the files attached; the files are never stored (only their names and sizes,
 * listed under "Sent by email"), so sending them again means adding them
 * again. Guests read the note once they sign in with their booking's email.
 */
export function SessionNotes({ booking }: { booking: DashboardBooking }) {
  const { content, token } = useDashboard();
  const s = content.notes.session;
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [body, setBody] = useState("");
  const [language, setLanguage] = useState<WritingLanguage>(booking.locale === "hi" || booking.locale === "mr" ? booking.locale : "en");
  const [savedBody, setSavedBody] = useState("");
  const [sharedAt, setSharedAt] = useState<string | null>(null);
  /** Picked for the next email; they stay in this browser until it's sent. */
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState<SentFile[]>([]);
  const [busy, setBusy] = useState<"saving" | "sharing" | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let active = true;
    loadSessionNote(booking.id).then(
      (note) => {
        if (!active) return;
        setBody(note?.body ?? "");
        setSavedBody(note?.body ?? "");
        setSharedAt(note?.sharedAt ?? null);
        setSent(note?.files ?? []);
        setLoaded(true);
      },
      () => active && setLoaded(true),
    );
    return () => {
      active = false;
    };
  }, [booking.id]);

  const failed = () => toast({ text: content.common.error, tone: "error" });

  const problemText = (problem: AttachmentProblem) =>
    problem.kind === "type"
      ? fillTemplate(s.wrongType, { name: problem.name })
      : problem.kind === "count"
        ? fillTemplate(s.tooMany, { count: NOTE_FILES_MAX_COUNT })
        : fillTemplate(s.tooBig, { max: MAX_LABEL });

  const save = async () => {
    setBusy("saving");
    try {
      await saveSessionNote(booking.id, body);
      setSavedBody(body.trim());
      setBody(body.trim());
      toast({ text: s.saved });
    } catch {
      failed();
    } finally {
      setBusy(null);
    }
  };

  /** Adds files for the next email, if they still fit in one. */
  const add = (picked: FileList | File[]) => {
    const next = [...files, ...[...picked].filter((file) => !files.some((have) => sameFile(have, file)))];
    const problem = attachmentProblem(next);
    if (problem) toast({ text: problemText(problem), tone: "error" });
    else setFiles(next);
    if (input.current) input.current.value = "";
  };

  const remove = (file: File) => setFiles(files.filter((item) => item !== file));

  const share = async () => {
    setBusy("sharing");
    try {
      if (body.trim() !== savedBody) {
        await saveSessionNote(booking.id, body);
        setSavedBody(body.trim());
      }
      const result = await api.shareNotes(booking.id, files, token);
      setSharedAt(result.sharedAt);
      setSent(result.files);
      setFiles([]);
      toast({ text: s.sharedToast });
    } catch (error) {
      if (error instanceof ApiError && error.status === 413) toast({ text: fillTemplate(s.tooBig, { max: MAX_LABEL }), tone: "error" });
      else failed();
    } finally {
      setBusy(null);
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    add(event.dataTransfer.files);
  };

  const dirty = body.trim() !== savedBody;
  const hasSomething = Boolean(savedBody || body.trim()) || files.length > 0;
  const total = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <Panel title={s.title} text={s.text}>
      {!booking.hasAccount ? <p className="mb-3 rounded-2xl bg-accent/10 px-4 py-2.5 text-sm text-fg [overflow-wrap:anywhere]">{fillTemplate(s.guest, { email: booking.contactEmail })}</p> : null}
      <NoteField value={body} onChange={setBody} language={language} onLanguage={setLanguage} placeholder={s.placeholder} label={s.title} max={MAX_NOTE} disabled={!loaded} tall />
      {dirty ? (
        <Button className="mt-2 h-9 px-4" disabled={busy !== null || body.length > MAX_NOTE} onClick={save}>
          {busy === "saving" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {s.save}
        </Button>
      ) : null}

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-fg">{s.files}</p>
        {files.length > 0 ? <p className="text-xs tabular-nums text-muted">{fillTemplate(s.total, { size: sizeLabel(total), max: MAX_LABEL })}</p> : null}
      </div>
      <ul className="mt-2 space-y-2">
        <AnimatePresence initial={false}>
          {files.map((file) => {
            const Icon = file.type.startsWith("image/") ? FileImage : FileText;
            return (
              <m.li
                key={`${file.name}-${file.size}-${file.lastModified}`}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 20, transition: { duration: 0.15 } }}
                transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
                className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-2 pl-3"
              >
                <Icon className="size-5 shrink-0 text-accent-ink" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg" title={file.name}>
                  {file.name}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted">{sizeLabel(file.size)}</span>
                <button
                  type="button"
                  onClick={() => remove(file)}
                  disabled={busy === "sharing"}
                  aria-label={fillTemplate(s.remove, { name: file.name })}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 dark:hover:text-rose-300"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </m.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "mt-2 flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-colors",
          dragging ? "border-accent-ink bg-accent/10" : "border-border",
        )}
      >
        <UploadCloud className={cn("size-6 transition-transform", dragging ? "-translate-y-0.5 text-accent-ink" : "text-muted")} aria-hidden />
        <input
          ref={input}
          type="file"
          multiple
          accept={NOTE_FILE_TYPES.join(",")}
          className="sr-only"
          id={`files-${booking.id}`}
          disabled={busy === "sharing"}
          onChange={(event) => event.target.files && add(event.target.files)}
        />
        <label
          htmlFor={`files-${booking.id}`}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-within:ring-2 focus-within:ring-accent"
        >
          {s.upload}
        </label>
        <p className="text-xs text-muted">{fillTemplate(s.uploadHint, { max: MAX_LABEL })}</p>
      </div>

      {sent.length > 0 ? (
        <div className="mt-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-fg">
            <MailCheck className="size-4 text-accent-ink" aria-hidden />
            {s.sent}
          </p>
          <ul className="mt-1.5 space-y-1">
            {sent.map((file, index) => (
              <li key={`${file.name}-${file.sentAt}-${index}`} className="flex items-baseline gap-2 text-xs text-muted">
                <span className="min-w-0 flex-1 truncate text-fg" title={file.name}>
                  {file.name}
                </span>
                <span className="shrink-0 tabular-nums">{sizeLabel(file.size)}</span>
                <span className="shrink-0">{formatDateTime(file.sentAt, "en", IST)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-5 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={busy !== null || !hasSomething || body.length > MAX_NOTE} onClick={share}>
            {busy === "sharing" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
            {sharedAt ? s.shareAgain : s.share}
          </Button>
          <p className="inline-flex items-center gap-1.5 text-xs text-muted">
            <Mail className="size-3.5" aria-hidden />
            {sharedAt ? fillTemplate(s.shared, { time: formatDateTime(sharedAt, "en", IST) }) : s.notShared}
          </p>
        </div>
        {sharedAt && files.length === 0 ? <p className="mt-2 text-xs text-muted">{s.resendHint}</p> : null}
      </div>
    </Panel>
  );
}
