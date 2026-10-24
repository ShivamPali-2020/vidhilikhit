"use client";

import { m } from "motion/react";
import type { ReactNode } from "react";
import { inViewOnce, revealTransition, riseVariants } from "./presets";

type RevealProps = {
  children: ReactNode;
  className?: string;
  /** Seconds to wait after the element scrolls into view. */
  delay?: number;
};

/**
 * Fades and lifts its content into place the first time it scrolls into view.
 * Use for below-the-fold content; the hero uses CSS (`animate-rise`) instead so
 * it appears before JavaScript loads.
 */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  return (
    <m.div
      className={className}
      variants={riseVariants}
      initial="hidden"
      whileInView="visible"
      viewport={inViewOnce}
      transition={{ ...revealTransition, delay }}
    >
      {children}
    </m.div>
  );
}
