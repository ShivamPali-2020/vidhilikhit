import type { Transition, Variants } from "motion/react";

/**
 * Shared animation timing, so every section moves with the same feel.
 * See `docs/design-system/SKILL.md` → Motion.
 */

/** Soft "settle into place" easing used across the site. */
export const EASE_OUT_SOFT = [0.22, 1, 0.36, 1] as const;

export const revealTransition: Transition = { duration: 0.7, ease: EASE_OUT_SOFT };

/** Fade + rise, used by `Reveal` and `StaggerItem`. */
export const riseVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: revealTransition },
};

/** Parent variant that reveals its children one after another. */
export const staggerVariants = (stagger = 0.08): Variants => ({
  hidden: {},
  visible: { transition: { staggerChildren: stagger } },
});

/** Start animating when 15% of the element is on screen, and only once. */
export const inViewOnce = { once: true, amount: 0.15 } as const;
