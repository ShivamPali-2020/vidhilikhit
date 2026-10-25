import { cn } from "@/lib/utils/cn";

type GrahaId = "surya" | "chandra" | "mangal" | "budh" | "guru" | "shukra" | "shani" | "rahu" | "ketu";

type Graha = {
  id: GrahaId;
  /** Starting position on the ring, in degrees clockwise from the top. */
  angle: number;
  /** Tailwind size class of the planet dot. */
  size: string;
};

type Ring = {
  /** How far the ring sits inside the illustration (Tailwind inset class). */
  inset: string;
  animation: string;
  border: string;
  grahas: Graha[];
};

/** Full class names, so Tailwind can find them (colours from `themeConfig.graha`). */
const FILL: Record<GrahaId, string> = {
  surya: "bg-graha-surya",
  chandra: "bg-graha-chandra",
  mangal: "bg-graha-mangal",
  budh: "bg-graha-budh",
  guru: "bg-graha-guru",
  shukra: "bg-graha-shukra",
  shani: "bg-graha-shani",
  rahu: "bg-graha-rahu",
  ketu: "bg-graha-ketu",
};

const RINGS: Ring[] = [
  {
    inset: "inset-[24%]",
    animation: "motion-safe:animate-orbit-inner",
    border: "border-brand-gold/30 dark:border-brand-gold/20",
    grahas: [
      { id: "chandra", angle: 35, size: "size-2.5" },
      { id: "budh", angle: 165, size: "size-2" },
      { id: "shukra", angle: 265, size: "size-3" },
    ],
  },
  {
    inset: "inset-[12%]",
    animation: "motion-safe:animate-orbit-middle",
    border: "border-brand-gold/25 dark:border-brand-gold/15",
    grahas: [
      { id: "surya", angle: 80, size: "size-5" },
      { id: "mangal", angle: 205, size: "size-2.5" },
      { id: "guru", angle: 315, size: "size-4" },
    ],
  },
  {
    inset: "inset-0",
    animation: "motion-safe:animate-orbit-outer",
    border: "border-dashed border-brand-gold/25 dark:border-brand-gold/15",
    grahas: [
      { id: "shani", angle: 120, size: "size-3.5" },
      // Rahu and Ketu are the Moon's nodes: always exactly opposite each other.
      { id: "rahu", angle: 20, size: "size-3" },
      { id: "ketu", angle: 200, size: "size-3" },
    ],
  },
];

type GrahaOrbitsProps = { className?: string };

/**
 * The nine grahas circling on three thin gold rings (hero background).
 * Pure CSS animation; each ring turns at its own speed, the outer one
 * backwards like Rahu and Ketu. Still when the visitor prefers reduced motion.
 */
export function GrahaOrbits({ className }: GrahaOrbitsProps) {
  return (
    <div aria-hidden className={cn("pointer-events-none relative aspect-square", className)}>
      {RINGS.map((ring) => (
        <div key={ring.inset} className={cn("absolute rounded-full border", ring.inset, ring.border, ring.animation)}>
          {ring.grahas.map((graha) => (
            // A full-size layer turned to the planet's angle; the planet sits at its top edge.
            <div key={graha.id} className="absolute inset-0" style={{ transform: `rotate(${graha.angle}deg)` }}>
              <span
                className={cn(
                  "absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full",
                  FILL[graha.id],
                  graha.size,
                )}
              >
                {graha.id === "surya" ? (
                  <span className="absolute -inset-2 rounded-full bg-graha-surya/40 blur-md" />
                ) : null}
                {graha.id === "shani" ? (
                  <span className="absolute left-1/2 top-1/2 h-1.5 w-7 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-[50%] border border-graha-shani/80" />
                ) : null}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
