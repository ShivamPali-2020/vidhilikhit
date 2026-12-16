"use client";

import { m, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tipSpot, type TipSpot } from "@/lib/insights/tip";
import { cn } from "@/lib/utils/cn";

/** How long the bubble waits after the pointer leaves, so it can be reached. */
const LINGER_MS = 120;

/**
 * A button that opens a small floating bubble of text (Insights' "How this is
 * counted"), so opening it never moves anything on the page. On a computer it
 * opens on hover or keyboard focus; a tap or click pins it open (tap again,
 * Esc, tapping elsewhere, scrolling or resizing closes it). The bubble is
 * placed by `tipSpot()` (under the button, inside the window, above when
 * there's no room) and rendered in the page's top layer: the open dialog the
 * button is in, else `body`.
 */
export function InfoTip({ text, label, children, className }: { text: string; label: string; children: ReactNode; className?: string }) {
  const id = useId();
  const still = useReducedMotion();
  const button = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const linger = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [spot, setSpot] = useState<(TipSpot & { pinned: boolean; host: Element; viewHeight: number }) | null>(null);

  const stay = () => {
    if (linger.current) clearTimeout(linger.current);
    linger.current = null;
  };
  const open = (pinned: boolean) => {
    const at = button.current;
    if (!at) return;
    stay();
    const box = at.getBoundingClientRect();
    setSpot({ ...tipSpot(box, { width: window.innerWidth, height: window.innerHeight }), pinned, host: at.closest("dialog[open]") ?? document.body, viewHeight: window.innerHeight });
  };
  const close = () => {
    stay();
    setSpot(null);
  };
  const leave = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    stay();
    linger.current = setTimeout(() => setSpot((current) => (current?.pinned ? current : null)), LINGER_MS);
  };

  useEffect(() => {
    if (!spot) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSpot(null);
        button.current?.focus();
      }
    };
    const onDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (!button.current?.contains(target) && !bubble.current?.contains(target)) setSpot(null);
    };
    const onMove = () => setSpot(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onMove, { capture: true, passive: true });
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onMove, { capture: true });
      window.removeEventListener("resize", onMove);
    };
  }, [spot]);

  useEffect(() => stay, []);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={spot !== null}
        aria-describedby={spot ? id : undefined}
        onClick={() => (spot?.pinned ? close() : open(true))}
        onPointerEnter={(event) => event.pointerType === "mouse" && !spot && open(false)}
        onPointerLeave={leave}
        onFocus={(event) => !spot && event.currentTarget.matches(":focus-visible") && open(false)}
        onBlur={() => !spot?.pinned && close()}
        className={cn("inline-flex items-center gap-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent", className)}
      >
        {children}
      </button>
      {spot
        ? createPortal(
            <m.div
              ref={bubble}
              id={id}
              role="tooltip"
              onPointerEnter={stay}
              onPointerLeave={leave}
              initial={still ? false : { opacity: 0, y: spot.above ? 4 : -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              style={spot.above ? { left: spot.left, bottom: spot.viewHeight - spot.top, width: spot.width } : { left: spot.left, top: spot.top, width: spot.width }}
              className="fixed z-[70] rounded-2xl bg-surface px-3.5 py-2.5 text-left text-xs font-normal leading-relaxed text-fg shadow-xl ring-1 ring-border"
            >
              {text}
            </m.div>,
            spot.host,
          )
        : null}
    </>
  );
}
