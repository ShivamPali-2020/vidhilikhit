"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/** How far ahead of the foot coming into view the next page is asked for. */
const AHEAD = "0px 0px 600px 0px";

/** The nearest box around `node` that scrolls (the sheet's body), so "near the bottom" is measured inside it. */
const scrollParent = (node: Element): Element | null => {
  for (let at = node.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === "auto" || overflowY === "scroll") return at;
  }
  return null;
};

/**
 * Infinite scrolling: put the returned ref on the list's foot, and `onView`
 * runs when it comes within ~600 px of view inside its scrolling box, while
 * `enabled`. `shown` (the rows shown) re-arms it after each page, so a page
 * that doesn't fill the box loads the next one straight away. Without
 * `IntersectionObserver` nothing happens and the foot's button does it.
 */
export function useLoadOnView(enabled: boolean, shown: number, onView: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const fire = useEffectEvent(onView);
  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && fire(), { root: scrollParent(node), rootMargin: AHEAD });
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, shown]);
  return ref;
}
