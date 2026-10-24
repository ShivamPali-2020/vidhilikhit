"use client";

import { m } from "motion/react";
import type { ComponentProps } from "react";
import { inViewOnce, riseVariants, staggerVariants } from "./presets";

type StaggerGroupProps = ComponentProps<typeof m.ul> & {
  /** Seconds between each child starting. */
  stagger?: number;
};

/** A list whose `StaggerItem` children rise into view one after another. */
export function StaggerGroup({ stagger, ...props }: StaggerGroupProps) {
  return (
    <m.ul
      variants={staggerVariants(stagger)}
      initial="hidden"
      whileInView="visible"
      viewport={inViewOnce}
      {...props}
    />
  );
}

/** One item inside a `StaggerGroup`. */
export function StaggerItem(props: ComponentProps<typeof m.li>) {
  return <m.li variants={riseVariants} {...props} />;
}
