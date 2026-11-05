"use client";

import { FileImage, FileText, Loader2, Paperclip, Trash2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useRef, useState } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { removeCampaignFile, uploadCampaignFiles } from "@/lib/dashboard/campaign-media";
import { saveCampaignFiles } from "@/lib/dashboard/marketing-data";
import { fillTemplate } from "@/lib/format";
import { attachmentProblem, CAMPAIGN_FILES_MAX_BYTES, CAMPAIGN_FILES_MAX_COUNT, NOTE_FILE_TYPES, sizeLabel } from "@/lib/notes/attachments";
import type { CampaignFile } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Panel } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type Labels = DashboardContent["campaigns"]["editor"]["files"];
const MAX = sizeLabel(CAMPAIGN_FILES_MAX_BYTES);

/**
 * Files attached to every email of a campaign (a brochure, a calendar…). A
 * draft adds and removes them at once; they're stored only until the
 * campaign has gone out (the backend then deletes them, keeping their
 * names). Once sent, it lists what went.
 */
export function CampaignFiles({ campaignId, files, editable, onChange, labels: f }: { campaignId: string; files: CampaignFile[]; editable: boolean; onChange: (files: CampaignFile[]) => void; labels: Labels }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const total = files.reduce((sum, file) => sum + file.size, 0);

  if (!editable) {
    if (files.length === 0) return null;
    return (
      <Panel title={f.title}>
        <p className="mt-2 text-sm text-fg">
          {f.sentWith} {files.map((file) => file.name).join(", ")}
        </p>
        <p className="mt-1 text-xs text-muted">{f.deletedAfter}</p>
      </Panel>
    );
  }

  const add = async (picked: FileList | null) => {
    const list = [...(picked ?? [])];
    if (input.current) input.current.value = "";
    if (list.length === 0) return;
    const kept = files.filter((file) => !list.some((item) => item.name === file.name));
    const problem = attachmentProblem([...kept, ...list], { maxBytes: CAMPAIGN_FILES_MAX_BYTES, maxCount: CAMPAIGN_FILES_MAX_COUNT });
    if (problem) {
      toast({
        text: problem.kind === "type" ? fillTemplate(f.wrongType, { name: problem.name }) : problem.kind === "count" ? fillTemplate(f.tooMany, { count: CAMPAIGN_FILES_MAX_COUNT }) : fillTemplate(f.tooBig, { max: MAX }),
        tone: "error",
      });
      return;
    }
    setBusy(true);
    try {
      const added = await uploadCampaignFiles(campaignId, list);
      const next = [...kept, ...added];
      await saveCampaignFiles(campaignId, next);
      onChange(next);
    } catch {
      toast({ text: f.failed, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (file: CampaignFile) => {
    const next = files.filter((item) => item !== file);
    onChange(next);
    try {
      await saveCampaignFiles(campaignId, next);
      await removeCampaignFile(campaignId, file).catch(() => undefined);
      toast({ text: f.removed });
    } catch {
      onChange(files);
      toast({ text: f.failed, tone: "error" });
    }
  };

  return (
    <Panel title={f.title} text={fillTemplate(f.text, { max: MAX })}>
      <ul className="mt-3 space-y-2">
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
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg" title={file.name}>
                  {file.name}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted">{sizeLabel(file.size)}</span>
                <button
                  type="button"
                  onClick={() => void remove(file)}
                  aria-label={fillTemplate(f.remove, { name: file.name })}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 dark:hover:text-rose-300"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </m.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input ref={input} type="file" multiple accept={NOTE_FILE_TYPES.join(",")} className="sr-only" id={`campaign-files-${campaignId}`} onChange={(event) => void add(event.target.files)} disabled={busy} />
        <label
          htmlFor={`campaign-files-${campaignId}`}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-within:ring-2 focus-within:ring-accent"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Paperclip className="size-4 text-accent-ink" aria-hidden />}
          {busy ? f.adding : f.add}
        </label>
        {files.length > 0 ? <span className="text-xs tabular-nums text-muted">{fillTemplate(f.total, { size: sizeLabel(total), max: MAX })}</span> : null}
      </div>
    </Panel>
  );
}
