import { cn } from "@/lib/utils/cn";

type Star = { top: number; left: number; size: number; delay: number; duration: number };

/** Small deterministic random generator, so the stars are identical on every build. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const makeStars = (count: number, seed: number): Star[] => {
  const random = seeded(seed);
  return Array.from({ length: count }, () => ({
    top: random() * 100,
    left: random() * 100,
    size: 1 + random() * 2,
    delay: random() * 4,
    duration: 2.5 + random() * 3,
  }));
};

const STARS = makeStars(48, 7);

type StarFieldProps = { className?: string };

/**
 * Decorative twinkling stars filling the nearest positioned parent.
 * Twinkling stops when the visitor prefers reduced motion.
 */
export function StarField({ className }: StarFieldProps) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {STARS.map((star, index) => (
        <span
          key={index}
          className="absolute rounded-full bg-accent-ink/50 motion-safe:animate-twinkle dark:bg-fg/80"
          // Positions and timings are computed, so they are the one place inline styles are used.
          style={{
            top: `${star.top}%`,
            left: `${star.left}%`,
            width: `${star.size}px`,
            height: `${star.size}px`,
            animationDelay: `${star.delay}s`,
            animationDuration: `${star.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
