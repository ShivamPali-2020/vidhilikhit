"use client";

import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import type { ReactNode } from "react";

/**
 * Sets up Framer Motion (the `motion` package) for the whole site.
 *
 * - `LazyMotion` + `domAnimation` loads only the animation features we use, and
 *   `strict` makes sure components use the light `m.*` elements, not `motion.*`.
 * - `reducedMotion="user"` turns movement off for visitors whose device asks for
 *   reduced motion (fades still work).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
