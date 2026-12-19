"use client";

import { MessageCircle, Sparkles, X } from "lucide-react";
import { AnimatePresence, m, type Variants } from "motion/react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { ButtonLink } from "@/components/common/Button";
import { SaleBookLink } from "@/components/common/offers/SaleBookLink";
import { whatsappHref } from "@/lib/booking";
import { BOOKING_CHAT, type FreeTool } from "@/lib/insights/journey";
import { trackNudge } from "@/lib/insights/tracker";
import { hasMobileTabBar } from "@/lib/navigation";
import { canShowNudge, nudgeAfter, nudgeKey, readNudgeMemory, type NudgeMemory } from "@/lib/nudges";
import { cn } from "@/lib/utils/cn";
import type { Locale, ToolBooking, UiDictionary } from "@/types";

const STORE = "vl-nudge";
/** How far after a PDF download the card slides up. */
const AFTER_PDF_MS = 1500;

const recall = (): NudgeMemory => {
  try {
    return readNudgeMemory(window.localStorage.getItem(STORE));
  } catch {
    return {};
  }
};

const remember = (key: string, what: "shown" | "closed" | "tapped") => {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(nudgeAfter(recall(), key, what, Date.now())));
  } catch {
    // Private mode: the card simply may come back.
  }
};

/** Whether the end of `element` has moved into the top 40% of the screen (the visitor has scrolled past it). */
const scrolledPast = (element: HTMLElement | null) => element !== null && element.getBoundingClientRect().bottom < window.innerHeight * 0.4;

/** The card's lines come in one after another once it has landed. */
const STAGGER: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.09, delayChildren: 0.18 } } };
const ITEM: Variants = {
  hidden: { opacity: 0, y: 12 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 380, damping: 24 } },
};

/** A few stars (left %, top %, size px, delay s) twinkling behind the words. */
const STARS = [
  [8, 18, 2, 0],
  [30, 72, 1.5, 0.8],
  [52, 12, 2, 1.6],
  [74, 64, 1.5, 0.4],
  [90, 30, 2.5, 1.2],
] as const;

/** The card's night sky: twinkling stars, a drifting gold glow and a light sweeping across (CSS; still with reduced motion). */
function Sky() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className="absolute -right-10 -top-12 size-36 rounded-full bg-[radial-gradient(closest-side,theme(colors.brand.gold/35%),transparent)] motion-safe:animate-float" />
      <span className="absolute -bottom-14 -left-10 size-32 rounded-full bg-[radial-gradient(closest-side,theme(colors.rose.400/25%),transparent)] motion-safe:animate-float motion-safe:[animation-delay:-3s]" />
      {STARS.map(([left, top, size, delay]) => (
        <span
          key={`${left}-${top}`}
          className="absolute rounded-full bg-brand-ivory motion-safe:animate-twinkle"
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${delay}s` }}
        />
      ))}
      <span className="absolute inset-0 bg-[linear-gradient(110deg,transparent_40%,theme(colors.brand.ivory/14%)_50%,transparent_60%)] bg-[length:250%_100%] bg-no-repeat motion-safe:animate-[shimmer_3.5s_linear_infinite]" />
    </span>
  );
}

type NudgeCardProps = {
  tool: FreeTool;
  /** On a Rashifal page, its rashi ("tula"): each rashi's card counts on its own. */
  rashi?: string;
  /** The heading (the tool's personal card title, or Rashifal's "This was for every Tula"). */
  title: string;
  text: string;
  /** The WhatsApp message its Ask opens, already written (`src/lib/nudges.ts`). */
  message: string;
  /** Book ("Book a consultation" on every page): the consultation the tool's card books (`toolBooking()`), else `href`. */
  booking: ToolBooking | null;
  href: string;
  labels: UiDictionary["tools"]["ask"]["popup"];
  locale: Locale;
  /** True once there's a result to talk about (always, on a Rashifal page). */
  armed: boolean;
  /** The element to scroll past first: the result's band, or the Rashifal reading. */
  watch: RefObject<HTMLElement | null>;
  /** How long after `armed` it waits as well (0 on Rashifal pages). */
  delayMs: number;
  /** Changes when a PDF was saved: the card then slides up shortly after, without waiting. */
  pdfSaved?: number;
};

/**
 * The corner nudge card (docs/sections/kundli-tool/SKILL.md → Nudges → The
 * corner card): a small card that slides up in the bottom corner after the
 * visitor has read their result (`delayMs` passed and `watch` scrolled past,
 * or just after a PDF download), never over the page and never taking focus.
 * Each tool's card, and on Rashifal each rashi's, at most once a day on this
 * device; ✕ keeps that card away for 3 days, Ask or Book for 30 (`vl-nudge`). Ask opens WhatsApp with the result
 * written; Book books the tool's consultation. Each is noted for Insights
 * (`trackNudge`): seen, ask, book.
 */
export function NudgeCard({ tool, rashi, title, text, message, booking, href, labels, locale, armed, watch, delayMs, pdfSaved = 0 }: NudgeCardProps) {
  const key = nudgeKey(tool, rashi);
  const [open, setOpen] = useState(false);
  // Once per page: after it has shown (or been decided against), it never re-arms here.
  const used = useRef(false);

  useEffect(() => {
    if (!armed || used.current) return;
    const show = () => {
      if (used.current) return;
      used.current = true;
      if (!canShowNudge(recall(), key, Date.now())) return;
      remember(key, "shown");
      trackNudge(tool, "seen");
      setOpen(true);
    };
    if (pdfSaved > 0) {
      const timer = window.setTimeout(show, AFTER_PDF_MS);
      return () => window.clearTimeout(timer);
    }
    let waited = delayMs === 0;
    let past = false;
    const check = () => {
      if (waited && past) show();
    };
    const onScroll = () => {
      past = past || scrolledPast(watch.current);
      check();
    };
    const timer = delayMs > 0 ? window.setTimeout(() => ((waited = true), check()), delayMs) : undefined;
    const frame = window.requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [armed, delayMs, key, pdfSaved, tool, watch]);

  const close = () => {
    remember(key, "closed");
    setOpen(false);
  };
  const tapped = (what: "ask" | "book") => () => {
    remember(key, "tapped");
    trackNudge(tool, what);
    setOpen(false);
  };

  const bookClass = "h-10 px-4 bg-brand-gold text-brand-indigo shadow-none motion-safe:animate-halo";
  return (
    <AnimatePresence>
      {open ? (
        <m.aside
          aria-label={labels.label}
          initial={{ opacity: 0, y: 120, scale: 0.85, rotate: -4 }}
          animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, y: 70, scale: 0.9, rotate: 3, transition: { duration: 0.25 } }}
          transition={{ type: "spring", stiffness: 320, damping: 17, mass: 0.9 }}
          whileHover={{ y: -4 }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          className={cn(
            "fixed left-3 right-[5.25rem] z-30 overflow-hidden rounded-3xl bg-brand-indigo p-[2px] shadow-2xl shadow-brand-indigo/40 sm:left-auto sm:w-[22rem] md:right-24 md:bottom-6",
            hasMobileTabBar() ? "bottom-24" : "bottom-5",
          )}
        >
          {/* The border: a gold and rose light running round the edge (still, with reduced motion). */}
          <span
            aria-hidden
            className="absolute -inset-[100%] bg-[conic-gradient(from_0deg,transparent_0deg,theme(colors.brand.gold)_50deg,theme(colors.rose.400)_110deg,transparent_170deg,transparent_360deg)] motion-safe:animate-[orbit_3.5s_linear_infinite]"
          />
          <div className="relative overflow-hidden rounded-[calc(1.5rem-2px)] bg-brand-indigo p-4 text-brand-ivory">
            <Sky />
            <m.div variants={STAGGER} initial="hidden" animate="shown" className="relative">
              <button
                type="button"
                onClick={close}
                aria-label={labels.close}
                title={labels.close}
                className="absolute -right-1.5 -top-1.5 grid size-8 place-items-center rounded-full text-brand-lavender transition-[transform,background-color,color] duration-300 hover:rotate-90 hover:bg-brand-ivory/10 hover:text-brand-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
              >
                <X className="size-4" aria-hidden />
              </button>
              <m.p variants={ITEM} className="flex items-start gap-2 pr-8 font-display text-lg font-semibold leading-snug">
                <m.span
                  aria-hidden
                  className="mt-1 shrink-0 text-brand-gold"
                  animate={{ rotate: [0, 18, -12, 0], scale: [1, 1.35, 1.1, 1] }}
                  transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
                >
                  <Sparkles className="size-4" />
                </m.span>
                <span className="text-balance break-words">{title}</span>
              </m.p>
              <m.p variants={ITEM} className="mt-1.5 text-sm leading-relaxed text-brand-lavender">
                {text}
              </m.p>
              <m.div variants={ITEM} className="mt-3.5 flex flex-wrap gap-2">
                <a
                  href={whatsappHref(message)}
                  {...BOOKING_CHAT}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={tapped("ask")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-ivory/10 px-4 text-sm font-semibold text-brand-ivory ring-1 ring-brand-ivory/20 transition-[transform,background-color] duration-200 hover:scale-105 hover:bg-brand-ivory/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  <m.span
                    aria-hidden
                    className="inline-flex"
                    animate={{ rotate: [0, -14, 12, -8, 6, 0] }}
                    transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 2.6, delay: 0.9 }}
                  >
                    <MessageCircle className="size-4" />
                  </m.span>
                  {labels.ask}
                </a>
                {booking ? (
                  <SaleBookLink href={booking.href} sale={booking.sale} locale={locale} onClick={tapped("book")} className={bookClass}>
                    {labels.book}
                  </SaleBookLink>
                ) : (
                  <ButtonLink href={href} locale={locale} onClick={tapped("book")} className={bookClass}>
                    {labels.book}
                  </ButtonLink>
                )}
              </m.div>
            </m.div>
          </div>
        </m.aside>
      ) : null}
    </AnimatePresence>
  );
}
