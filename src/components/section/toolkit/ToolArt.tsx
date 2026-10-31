"use client";

import { m } from "motion/react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { cn } from "@/lib/utils/cn";
import type { ToolKey } from "./toolkit.schema";

const draw = (delay = 0) => ({
  initial: { pathLength: 0 },
  whileInView: { pathLength: 1 },
  viewport: { once: true, amount: 0.5 },
  transition: { duration: 1.6, delay, ease: EASE_OUT_SOFT },
});

type ToolArtProps = { tool: ToolKey; className?: string };

/** Rounds a coordinate so the server and the browser print the same number (their sin/cos differ in the last digits). */
const px = (value: number) => Math.round(value * 100) / 100;

/**
 * A small line drawing per tool that animates once when seen: the Kundli
 * chart draws itself, the Milan rings slide together, and so on.
 */
export function ToolArt({ tool, className }: ToolArtProps) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <svg viewBox="0 0 120 120" className={cn("overflow-visible", className)} aria-hidden {...common}>
      {tool === "kundli" ? (
        <>
          <m.path d="M10 10h100v100H10Z" {...draw()} />
          <m.path d="M10 10l100 100M110 10 10 110" {...draw(0.3)} />
          <m.path d="M60 10l50 50-50 50-50-50Z" {...draw(0.6)} />
          <m.circle
            cx={60}
            cy={34}
            r={3}
            className="fill-current"
            initial={{ scale: 0 }}
            whileInView={{ scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 1.6 }}
          />
          <m.circle
            cx={86}
            cy={60}
            r={2.5}
            className="fill-current"
            initial={{ scale: 0 }}
            whileInView={{ scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 1.8 }}
          />
          <m.circle
            cx={36}
            cy={84}
            r={2.5}
            className="fill-current"
            initial={{ scale: 0 }}
            whileInView={{ scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 2 }}
          />
        </>
      ) : null}
      {tool === "kundliMatching" ? (
        <>
          <m.circle
            cx={60}
            cy={60}
            r={30}
            initial={{ x: -22 }}
            whileInView={{ x: -13 }}
            viewport={{ once: true }}
            transition={{ duration: 1.4, ease: EASE_OUT_SOFT }}
          />
          <m.circle
            cx={60}
            cy={60}
            r={30}
            initial={{ x: 22 }}
            whileInView={{ x: 13 }}
            viewport={{ once: true }}
            transition={{ duration: 1.4, ease: EASE_OUT_SOFT }}
          />
          <m.path
            d="M60 50c-3-6-12-6-12 2 0 6 12 12 12 12s12-6 12-12c0-8-9-8-12-2Z"
            className="fill-current"
            initial={{ scale: 0, opacity: 0 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 1.1 }}
          />
        </>
      ) : null}
      {tool === "manglik" ? (
        <>
          <m.circle cx={52} cy={68} r={26} {...draw()} />
          <m.path d="M71 49l22-22M76 27h17v17" {...draw(0.5)} />
        </>
      ) : null}
      {tool === "panchang" ? (
        <>
          <m.circle cx={48} cy={56} r={18} {...draw()} />
          <m.path d="M48 26v-8M48 94v-8M18 56h-8M86 56h-8M27 35l-6-6M75 83l-6-6M27 77l-6 6" {...draw(0.4)} />
          <m.path d="M96 74a18 18 0 1 1-18-22 14 14 0 0 0 18 22Z" {...draw(0.8)} />
        </>
      ) : null}
      {tool === "horoscope" ? (
        <>
          <m.circle cx={60} cy={60} r={44} {...draw()} />
          <m.circle cx={60} cy={60} r={30} strokeDasharray="2 5" {...draw(0.3)} />
          <g className="motion-safe:animate-orbit-slow [transform-origin:60px_60px]">
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI) / 6;
              return (
                <line
                  key={i}
                  x1={px(60 + Math.sin(a) * 36)}
                  y1={px(60 - Math.cos(a) * 36)}
                  x2={px(60 + Math.sin(a) * 44)}
                  y2={px(60 - Math.cos(a) * 44)}
                />
              );
            })}
          </g>
          <path d="M66 50a12 12 0 1 0 0 20 10 10 0 1 1 0-20Z" className="fill-current" />
        </>
      ) : null}
    </svg>
  );
}
