import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { Logo } from "@/components/common/logo/Logo";
import { cn } from "@/lib/utils/cn";
import { GrahaOrbits } from "./GrahaOrbits";

/** Rounded to 0.01 so the markup is identical however it is rendered. */
const round = (value: number) => Math.round(value * 100) / 100;

/** A point on a circle around the centre (200, 200), `angle` in degrees clockwise from the top. */
const polar = (radius: number, angle: number) => {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: round(200 + radius * Math.cos(radians)), y: round(200 + radius * Math.sin(radians)) };
};

/** Dial ticks every 5°, longer at each sign boundary (every 30°). */
const TICKS = Array.from({ length: 72 }, (_, i) => {
  const angle = i * 5;
  const major = angle % 30 === 0;
  return { angle, major, from: polar(major ? 176 : 186, angle), to: polar(196, angle) };
});

/** Each rashi sits in the middle of its 30° sector; positions are % of the wheel. */
const SIGNS = Array.from({ length: 12 }, (_, rashi) => {
  const { x, y } = polar(158, rashi * 30 + 15);
  return { rashi, left: round(x / 4), top: round(y / 4) };
});

type ZodiacWheelProps = { className?: string };

/**
 * Hero illustration: a slowly turning zodiac dial with the twelve rashi
 * glyphs, the nine grahas on their rings inside it, and the logo mandala at
 * the centre. Decorative and CSS-only; still when motion is reduced.
 */
export function ZodiacWheel({ className }: ZodiacWheelProps) {
  return (
    <div aria-hidden className={cn("pointer-events-none relative aspect-square", className)}>
      {/* Warm glow behind the whole wheel. */}
      <div className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle,rgb(var(--c-accent)/0.28),transparent_68%)] dark:bg-[radial-gradient(circle,rgb(var(--c-accent)/0.18),transparent_68%)]" />

      <div className="absolute inset-0 motion-safe:animate-orbit-slower">
        <svg viewBox="0 0 400 400" className="absolute inset-0 size-full text-brand-gold">
          <circle cx="200" cy="200" r="197" fill="none" stroke="currentColor" strokeOpacity="0.45" />
          <circle cx="200" cy="200" r="176" fill="none" stroke="currentColor" strokeOpacity="0.3" />
          <circle cx="200" cy="200" r="140" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeDasharray="2 5" />
          {TICKS.map((tick) => (
            <line
              key={tick.angle}
              x1={tick.from.x}
              y1={tick.from.y}
              x2={tick.to.x}
              y2={tick.to.y}
              stroke="currentColor"
              strokeOpacity={tick.major ? 0.6 : 0.3}
              strokeWidth={tick.major ? 1.4 : 0.8}
            />
          ))}
          {/* Sign boundaries between the dial and the inner ring. */}
          {TICKS.filter((tick) => tick.major).map((tick) => {
            const inner = polar(140, tick.angle);
            return (
              <line
                key={`sector-${tick.angle}`}
                x1={inner.x}
                y1={inner.y}
                x2={tick.from.x}
                y2={tick.from.y}
                stroke="currentColor"
                strokeOpacity="0.18"
              />
            );
          })}
        </svg>
        {SIGNS.map((sign) => (
          <span
            key={sign.rashi}
            className="absolute grid size-[8.5%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-brand-gold/35 bg-surface/80 text-accent-ink shadow-sm backdrop-blur-sm"
            // Computed positions are the one place inline styles are used.
            style={{ left: `${sign.left}%`, top: `${sign.top}%` }}
          >
            <RashiGlyph rashi={sign.rashi} className="size-[55%]" />
          </span>
        ))}
      </div>

      <GrahaOrbits className="absolute inset-[22%] opacity-90" />
      <div className="absolute inset-[38%] opacity-30 dark:opacity-25">
        <Logo variant="mark" markClassName="text-brand-gold" className="size-full motion-safe:animate-orbit-slow" />
      </div>
    </div>
  );
}
