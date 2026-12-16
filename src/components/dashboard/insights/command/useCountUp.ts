"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A number counting up to `value` (easing out, about a second), from where it
 * was: zero the first time, the old number when the period changes. With
 * `animate` off (the device asks for less motion) it's simply the value.
 */
export function useCountUp(value: number, animate: boolean, duration = 900): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (!animate) return;
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const next = begin + (value - begin) * (1 - (1 - progress) ** 3);
      from.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, animate, duration]);
  return animate ? shown : value;
}
