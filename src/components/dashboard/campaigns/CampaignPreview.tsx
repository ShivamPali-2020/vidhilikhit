"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getPublicEnv } from "@/config/env";
import { fillTemplate } from "@/lib/format";
import { plainNote } from "@/lib/notes/markdown";
import { cn } from "@/lib/utils/cn";
import type { CampaignKind } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Panel, Segmented } from "../ui/controls";

type Labels = DashboardContent["campaigns"]["editor"];

type CampaignPreviewProps = {
  subject: string;
  body: string;
  kind: CampaignKind;
  files: string[];
  labels: Labels;
  untitled: string;
};

/** The phone and computer widths the email is shown at. */
const WIDTHS = { phone: "w-[375px]", computer: "w-[620px]" } as const;

/**
 * Exactly the email a client gets (the backend's own `campaignEmail`, loaded
 * when the preview first shows), with a sample name, at a phone's or a
 * computer's width, under how it reads in an inbox (sender, subject, first
 * words). Shown in a frame that runs no scripts.
 */
export function CampaignPreview({ subject, body, kind, files, labels, untitled }: CampaignPreviewProps) {
  const [device, setDevice] = useState<keyof typeof WIDTHS>("phone");
  const [html, setHtml] = useState<string | null>(null);
  const [height, setHeight] = useState(640);
  const frame = useRef<HTMLIFrameElement>(null);
  // The file names as one value, so a new list with the same names doesn't rebuild the email.
  const fileList = files.join("\n");

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void import("../../../../supabase/functions/_shared/marketing/marketing-email.ts").then(({ campaignEmail }) => {
        if (!active) return;
        const email = campaignEmail({
          subject,
          body,
          kind,
          files: fileList ? fileList.split("\n") : [],
          name: labels.sampleName,
          locale: "en",
          unsubscribeUrl: "#",
          siteUrl: getPublicEnv().siteUrl,
        });
        setHtml(email.html);
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [subject, body, kind, fileList, labels.sampleName]);

  /** The frame grows with the email, so the page scrolls instead of the frame. */
  const fit = () => {
    const document = frame.current?.contentDocument;
    if (document?.body) setHeight(Math.max(320, document.documentElement.scrollHeight));
  };

  const firstWords = plainNote(fillTemplate(body, { name: labels.sampleName }), { rich: true }).replace(/\s+/g, " ").slice(0, 110);

  return (
    <Panel title={labels.preview} text={labels.previewText}>
      <div className="mt-3 flex items-center justify-between gap-3">
        <Segmented
          label={labels.preview}
          value={device}
          onChange={setDevice}
          options={[
            { value: "phone", label: labels.phone },
            { value: "computer", label: labels.computer },
          ]}
        />
        {device === "phone" ? <Smartphone className="size-4 text-muted" aria-hidden /> : <Monitor className="size-4 text-muted" aria-hidden />}
      </div>

      {/* How it reads in an inbox. */}
      <div className="mt-4 flex gap-3 rounded-2xl border border-border bg-bg p-3">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-display text-sm font-bold text-on-primary">
          S
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-fg">{labels.inboxFrom}</p>
          <p className="truncate text-sm text-fg">{fillTemplate(subject, { name: labels.sampleName }) || untitled}</p>
          <p className="truncate text-xs text-muted">{firstWords}</p>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl bg-subtle/70 p-3">
        <div className={cn("mx-auto max-w-full transition-[width] duration-300", WIDTHS[device])}>
          {html ? (
            <iframe
              ref={frame}
              title={labels.preview}
              srcDoc={html}
              sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              onLoad={fit}
              style={{ height }}
              className="block w-full rounded-xl border-0 bg-white"
            />
          ) : (
            <p role="status" className="py-16 text-center text-sm text-muted">
              {labels.previewLoading}
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}
