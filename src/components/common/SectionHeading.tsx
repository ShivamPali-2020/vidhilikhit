import { cn } from "@/lib/utils/cn";
import { Eyebrow } from "./Eyebrow";
import { Reveal } from "./motion/Reveal";

type SectionHeadingProps = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: "center" | "left";
  /** Heading id, for `aria-labelledby` on the section. */
  id?: string;
  className?: string;
};

/** Eyebrow + `<h2>` + subtitle at the top of a section, revealed on scroll. */
export function SectionHeading({ eyebrow, title, subtitle, align = "center", id, className }: SectionHeadingProps) {
  return (
    <Reveal className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <h2
        id={id}
        className="mt-3 text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-fg md:text-[2.625rem]"
      >
        {title}
      </h2>
      {subtitle ? <p className="mt-4 text-pretty text-lg leading-relaxed text-muted">{subtitle}</p> : null}
    </Reveal>
  );
}
