"use client";

import { ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { localizedHref } from "@/lib/i18n/paths";
import { cn } from "@/lib/utils/cn";
import type { Locale } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Segmented } from "../ui/controls";

type PagePreviewProps = {
  /** The page's language-free path. */
  path: string;
  locale: Locale;
  /** Live text → the draft's text (trimmed), for every changed word. */
  words: Map<string, string>;
  /** Section ids to hide (sections hidden in the draft). */
  hidden: readonly string[];
  /** Text to find and highlight (the focused field's live words). */
  focus: { text: string; at: number } | null;
  labels: DashboardContent["pages"]["preview"];
  /** Fills the height it's given (the phone sheet) instead of the sticky column's. */
  fill?: boolean;
};

type Device = "computer" | "phone";
const WIDTHS: Record<Device, number> = { computer: 1280, phone: 390 };
const FOCUS_CLASS = "vl-preview-focus";

/** Every text node of a document's body, outside scripts and styles. */
const textNodes = (doc: Document): Text[] => {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest("script, style, noscript") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  return nodes;
};

/**
 * The real website page in a frame (same site, so the dashboard can reach
 * into it), at computer or phone width, scaled to fit. As fields change, the
 * page's own words are swapped for the draft's in place (matched by the live
 * text), hidden sections disappear, and the focused field's words are
 * scrolled to and outlined in gold. Links inside don't navigate. Things it
 * can't place (new list items, moved sections) show after publishing.
 */
export function PagePreview({ path, locale, words, hidden, focus, labels, fill }: PagePreviewProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Each text node's own words, before any swap (nodes belong to one document, so one map serves every page).
  const originals = useRef(new WeakMap<Text, string>());
  const [loaded, setLoaded] = useState<{ src: string; doc: Document } | null>(null);
  // Phones start with the phone view (a computer page scaled to a phone is too small to read).
  const [device, setDevice] = useState<Device>(() => (window.innerWidth < 768 ? "phone" : "computer"));
  const [box, setBox] = useState({ width: 0, height: 0 });
  const src = localizedHref(locale, path);
  const doc = loaded?.src === src ? loaded.doc : null;

  // Fit the frame to the space it has.
  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setBox({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Swap the words and hide sections; again whenever the page re-renders a part of itself.
  useEffect(() => {
    if (!doc?.body) return;
    let applying = false;
    const apply = () => {
      applying = true;
      for (const node of textNodes(doc)) {
        if (!originals.current.has(node)) originals.current.set(node, node.data);
        const original = originals.current.get(node) ?? node.data;
        const key = original.trim();
        const next = key ? words.get(key) : undefined;
        const wanted = next === undefined ? original : original.replace(key, next);
        if (node.data !== wanted) node.data = wanted;
      }
      doc.querySelectorAll<HTMLElement>("main section[id]").forEach((section) => {
        section.style.display = hidden.includes(section.id) ? "none" : "";
      });
      applying = false;
    };
    apply();
    let timer = 0;
    const observer = new MutationObserver(() => {
      if (applying) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(apply, 120);
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [doc, words, hidden]);

  // Find the focused field's words and point at them.
  useEffect(() => {
    if (!doc?.body || !focus?.text) return;
    const target = focus.text.trim();
    const node = textNodes(doc).find((item) => (originals.current.get(item) ?? item.data).trim() === target);
    const element = node?.parentElement;
    if (!element) return;
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    element.classList.add(FOCUS_CLASS);
    const timer = window.setTimeout(() => element.classList.remove(FOCUS_CLASS), 1800);
    return () => {
      window.clearTimeout(timer);
      element.classList.remove(FOCUS_CLASS);
    };
  }, [doc, focus]);

  const onLoad = () => {
    const frame = frameRef.current?.contentDocument;
    if (!frame) return;
    // The outline used to point at a field's words, in the page's own colours.
    const style = frame.createElement("style");
    style.textContent = `.${FOCUS_CLASS}{outline:3px solid rgb(var(--c-accent));outline-offset:4px;border-radius:6px;transition:outline-color .3s}`;
    frame.head.append(style);
    // A preview is for looking: links don't navigate.
    frame.addEventListener(
      "click",
      (event) => {
        if ((event.target as Element | null)?.closest?.("a")) event.preventDefault();
      },
      true,
    );
    // Let the page finish starting up before changing its words.
    window.setTimeout(() => setLoaded({ src, doc: frame }), 400);
  };

  const width = WIDTHS[device];
  const scale = box.width > 0 ? Math.min(1, box.width / width) : 1;
  const height = box.height > 0 ? box.height / scale : 800;

  return (
    <div className={cn("flex flex-col", fill ? "h-full" : "h-[calc(100dvh-9rem)]")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label={labels.title}
          value={device}
          onChange={setDevice}
          options={[
            { value: "computer", label: labels.computer },
            { value: "phone", label: labels.phone },
          ]}
        />
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {labels.open}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      <div ref={boxRef} className="relative mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-subtle">
        <div
          className={cn("absolute left-1/2 top-0 origin-top", device === "phone" && "py-3")}
          style={{ width, height: device === "phone" ? Math.min(height, 900) : height, transform: `translateX(-50%) scale(${scale})` }}
        >
          <iframe
            key={src}
            ref={frameRef}
            src={src}
            title={labels.title}
            onLoad={onLoad}
            className={cn("size-full bg-bg", device === "phone" && "rounded-[2rem] border-8 border-fg/80 shadow-xl")}
          />
        </div>
        {doc ? null : (
          <span className="absolute inset-0 grid place-items-center bg-subtle/70">
            <Loader2 className="size-6 animate-spin text-accent-ink" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">{labels.note}</p>
    </div>
  );
}
