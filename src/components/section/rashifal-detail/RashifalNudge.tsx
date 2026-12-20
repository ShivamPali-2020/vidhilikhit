"use client";

import { useRef, type ReactNode } from "react";
import { NudgeCard } from "@/components/common/astro/NudgeCard";
import type { Locale, ToolBooking, UiDictionary } from "@/types";

type RashifalNudgeProps = {
  /** The reading (and its quiet ask line): the card waits until the visitor has scrolled past it. */
  children: ReactNode;
  /** The rashi's slug ("tula"): each rashi's card counts on its own. */
  rashi: string;
  title: string;
  text: string;
  message: string;
  booking: ToolBooking | null;
  href: string;
  labels: UiDictionary["tools"]["ask"]["popup"];
  locale: Locale;
};

/**
 * A Rashifal page's corner nudge card (docs/sections/kundli-tool/SKILL.md →
 * Nudges → The corner card): it slides up once the visitor has read to the
 * end of the reading, at most once a day for each rashi (its own card).
 */
export function RashifalNudge({ children, ...card }: RashifalNudgeProps) {
  const readingRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={readingRef}>{children}</div>
      <NudgeCard tool="rashifal" {...card} armed watch={readingRef} delayMs={0} />
    </>
  );
}
