import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import type { RemedyId } from "@/types";

/** Eight lotus petals around a centre, reused by several drawings. */
const petals = (cx: number, cy: number, r: number, length: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    const tipX = cx + Math.cos(angle) * (r + length);
    const tipY = cy + Math.sin(angle) * (r + length);
    const side = 0.32;
    const leftX = cx + Math.cos(angle - side) * (r + length * 0.45);
    const leftY = cy + Math.sin(angle - side) * (r + length * 0.45);
    const rightX = cx + Math.cos(angle + side) * (r + length * 0.45);
    const rightY = cy + Math.sin(angle + side) * (r + length * 0.45);
    return `M${x.toFixed(1)} ${y.toFixed(1)} Q${leftX.toFixed(1)} ${leftY.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${rightX.toFixed(1)} ${rightY.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}Z`;
  }).join(" ");

/** Sacred-geometry drawings, one per remedy, on a 120×120 grid. */
const DRAWINGS: Record<RemedyId, ReactNode> = {
  // Yantra: square enclosure with four gates, circle, interlocking triangles and the bindu.
  yantra: (
    <>
      <path d="M14 14h36v-6h20v6h36v36h6v20h-6v36H70v6H50v-6H14V70H8V50h6Z" />
      <circle cx="60" cy="60" r="36" />
      <path d={petals(60, 60, 28, 8)} />
      <path d="M60 34 82 72H38Z" />
      <path d="M60 86 38 48h44Z" />
      <circle cx="60" cy="60" r="2.5" className="fill-current" />
    </>
  ),
  // Mantra: sound spreading out in rings from a still centre.
  mantra: (
    <>
      <circle cx="60" cy="60" r="6" className="fill-current" />
      <circle cx="60" cy="60" r="16" />
      <circle cx="60" cy="60" r="27" strokeDasharray="2 5" />
      <circle cx="60" cy="60" r="38" />
      <circle cx="60" cy="60" r="49" strokeDasharray="1 7" />
      <path d="M60 4v10M60 106v10M4 60h10M106 60h10" />
    </>
  ),
  // Gemology: a cut gemstone with its facets.
  gemology: (
    <>
      <path d="M34 26h52l20 24-46 50-46-50Z" />
      <path d="M14 50h92M34 26l12 24 14-24 14 24 12-24M46 50l14 50 14-50" />
      <path d="M96 14l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" className="fill-current" />
    </>
  ),
  // Vedic remedies: a diya with its flame.
  vedic: (
    <>
      <path d="M22 70c4 16 18 24 38 24s34-8 38-24Z" />
      <path d="M30 70h60M52 94l-4 12h24l-4-12" />
      <path d="M60 30c8 10 10 18 10 24a10 10 0 0 1-20 0c0-6 2-14 10-24Z" />
      <path d="M60 46c3 4 4 7 4 9a4 4 0 0 1-8 0c0-2 1-5 4-9Z" className="fill-current" />
      <path d="M60 10v8M36 22l5 6M84 22l-5 6M24 42l7 3M96 42l-7 3" />
    </>
  ),
  // Self-alignment: energy centres stacked on one line, held in a circle.
  "self-alignment": (
    <>
      <circle cx="60" cy="60" r="50" />
      <path d="M60 10v100" />
      <circle cx="60" cy="28" r="6" />
      <circle cx="60" cy="50" r="7" />
      <circle cx="60" cy="72" r="8" className="fill-current" />
      <circle cx="60" cy="94" r="5" />
      <path d="M30 60c10-12 50-12 60 0-10 12-50 12-60 0Z" />
    </>
  ),
  // Tantra: two triangles (shiva and shakti) inside a lotus.
  tantra: (
    <>
      <path d={petals(60, 60, 34, 16)} />
      <circle cx="60" cy="60" r="34" />
      <path d="M60 32 84 74H36Z" />
      <path d="M60 88 36 46h48Z" />
      <circle cx="60" cy="60" r="4" className="fill-current" />
    </>
  ),
};

type RemedyArtProps = { remedy: RemedyId; className?: string };

/** Line drawing for a remedy, in the current text colour. Decorative. */
export function RemedyArt({ remedy, className }: RemedyArtProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("overflow-visible", className)}
      aria-hidden
    >
      {DRAWINGS[remedy]}
    </svg>
  );
}
