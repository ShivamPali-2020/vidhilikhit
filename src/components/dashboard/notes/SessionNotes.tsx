"use client";

import { FileImage, FileText, Loader2, Mail, Send, Trash2, UploadCloud } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { api } from "@/lib/api/client";
import { listSessionFiles, loadSessionNote, removeSessionFile, saveSessionNote, sessionFileLink, uploadSessionFile } from "@/lib/dashboard/notes-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking, SessionFile } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";

/** What the private bucket takes (it refuses anything else too). */
const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"];
const MAX_BYTES = 10 * 1024 * 1024;

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * What Siddhesh shares with the client after their session: a note (remedies,
 * what to remember) and files (PDFs, pictures), dropped in or picked. The
 * client reads both on their account page; **Email the client** tells them
 * they're there (again after changes). Guests see them once they sign in with
 * their booking's email.
 */
export function SessionNotes({ booking }: { booking: DashboardBooking }) {
  const { content, token } = useDashboard();
  const s = content.notes.session;
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [body, setBody] = useState("");
  const [savedBody, setSavedBody] = useState("");
  const [sharedAt, setSharedAt] = useState<string | null>(null);
  const [files, setFiles] = useState<SessionFile[]>([]);
  const [busy, setBusy] = useState<"saving" | "uploading" | "sharing" | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([loadSessionNote(booking.id), listSessionFiles(booking.id).catch(() => [])]).then(
      ([note, list]) => {
        if (!active) return;
        setBody(note?.body ?? "");
        setSavedBody(note?.body ?? "");
        setSharedAt(note?.sharedAt ?? null);
        setFiles(list);
        setLoaded(true);
      },
      () => active && setLoaded(true),
    );
    return () => {
      active = false;
    };
  }, [booking.id]);

  const failed = () => toast({ text: content.common.error, tone: "error" });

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

  const upload = async (picked: FileList | File[]) => {
    const list = [...picked];
    const refused = list.find((file) => file.size > MAX_BYTES || !TYPES.includes(file.type));
    if (refused) {
      toast({ text: fillTemplate(refused.size > MAX_BYTES ? s.tooBig : s.wrongType, { name: refused.name }), tone: "error" });
      return;
    }
    if (list.length === 0) return;
    setBusy("uploading");
    try {
      for (const file of list) await uploadSessionFile(booking.id, file);
      setFiles(await listSessionFiles(booking.id));
      toast({ text: list.length === 1 ? s.uploadedOne : fillTemplate(s.uploaded, { count: list.length }) });
    } catch {
      failed();
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async (file: SessionFile) => {
    setFiles(files.filter((item) => item.path !== file.path));
    try {
      await removeSessionFile(file.path);
      toast({ text: s.removed });
    } catch {
      setFiles(files);
      failed();
    }
  };

  const open = async (file: SessionFile) => {
    try {
      window.open(await sessionFileLink(file.path), "_blank", "noopener,noreferrer");
    } catch {
      failed();
    }
  };

  const share = async () => {
    setBusy("sharing");
    try {
      if (body.trim() !== savedBody) {
        await saveSessionNote(booking.id, body);
        setSavedBody(body.trim());
      }
      const result = await api.shareNotes(booking.id, files.length, token);
      setSharedAt(result.sharedAt);
      toast({ text: s.sharedToast });
    } catch {
      failed();
    } finally {
      setBusy(null);
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void upload(event.dataTransfer.files);
  };

  const dirty = body.trim() !== savedBody;
  const hasSomething = Boolean(savedBody || body.trim()) || files.length > 0;

  return (
    <Panel title={s.title} text={s.text}>
      {!booking.hasAccount ? <p className="mb-3 rounded-2xl bg-accent/10 px-4 py-2.5 text-sm text-fg [overflow-wrap:anywhere]">{fillTemplate(s.guest, { email: booking.contactEmail })}</p> : null}
      <textarea
        value={body}
        rows={5}
        maxLength={8000}
        disabled={!loaded}
        aria-label={s.title}
        placeholder={s.placeholder}
        onChange={(event) => setBody(event.target.value)}
        lang={booking.locale}
        className="w-full resize-y rounded-2xl border border-border bg-bg px-3.5 py-3 text-base leading-relaxed text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-60 sm:text-sm"
      />
      {dirty ? (
        <Button className="mt-2 h-9 px-4" disabled={busy !== null} onClick={save}>
          {busy === "saving" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {s.save}
        </Button>
      ) : null}

      <p className="mt-5 text-sm font-semibold text-fg">{s.files}</p>
      <ul className="mt-2 space-y-2">
        <AnimatePresence initial={false}>
          {files.map((file) => {
            const Icon = file.type.startsWith("image/") ? FileImage : FileText;
            return (
              <m.li
                key={file.path}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 20, transition: { duration: 0.15 } }}
                transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
                className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-2 pl-3"
              >
                <Icon className="size-5 shrink-0 text-accent-ink" aria-hidden />
                <button
                  type="button"
                  onClick={() => open(file)}
                  aria-label={fillTemplate(s.open, { name: file.name })}
                  className="min-w-0 flex-1 truncate text-left text-sm font-medium text-fg underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {file.name}
                </button>
                <span className="shrink-0 text-xs tabular-nums text-muted">{sizeLabel(file.size)}</span>
                <button
                  type="button"
                  onClick={() => remove(file)}
                  aria-label={fillTemplate(s.remove, { name: file.name })}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:text-rose-300"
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
        <input ref={input} type="file" multiple accept={TYPES.join(",")} className="sr-only" id={`files-${booking.id}`} onChange={(event) => event.target.files && upload(event.target.files)} />
        <label
          htmlFor={`files-${booking.id}`}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-within:ring-2 focus-within:ring-accent"
        >
          {busy === "uploading" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {busy === "uploading" ? s.uploading : s.upload}
        </label>
        <p className="text-xs text-muted">{s.uploadHint}</p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <Button disabled={busy !== null || !hasSomething} onClick={share}>
          {busy === "sharing" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
          {sharedAt ? s.shareAgain : s.share}
        </Button>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted">
          <Mail className="size-3.5" aria-hidden />
          {sharedAt ? fillTemplate(s.shared, { time: formatDateTime(sharedAt, "en", IST) }) : s.notShared}
        </p>
      </div>
    </Panel>
  );
}
