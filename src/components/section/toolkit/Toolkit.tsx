import { ArrowUpRight } from "lucide-react";
import { Container } from "@/components/common/Container";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import { SectionHeading } from "@/components/common/SectionHeading";
import { isFeatureOn } from "@/config/features.config";
import { cn } from "@/lib/utils/cn";
import type { FeatureKey, SectionProps, ToolkitContent } from "@/types";
import { TiltCard } from "./TiltCard";
import { ToolArt } from "./ToolArt";
import type { ToolKey } from "./toolkit.schema";

/** Each tile's feature switch (hidden while its page is off) and its place in the bento grid. */
const TILES: Record<ToolKey, { feature: FeatureKey; layout: string }> = {
  kundli: { feature: "kundli", layout: "sm:col-span-2 lg:row-span-2" },
  kundliMatching: { feature: "kundliMatching", layout: "" },
  manglik: { feature: "manglik", layout: "" },
  panchang: { feature: "panchang", layout: "" },
  horoscope: { feature: "horoscope", layout: "" },
};

/**
 * "Cosmic Toolkit": the free tools as an asymmetric bento grid. The Kundli
 * tile is the big one; every tile is marked "Free · PDF".
 */
export function Toolkit({ id, content, locale }: SectionProps<ToolkitContent>) {
  const tiles = content.tiles.filter((tile) => isFeatureOn(TILES[tile.tool].feature));
  if (tiles.length === 0) return null;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-20 md:py-24">
      <Container>
        <SectionHeading
          id={`${id}-title`}
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
        />
        <StaggerGroup className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
          {tiles.map((tile, index) => {
            const big = index === 0 && tile.tool === "kundli";
            return (
              <StaggerItem key={tile.tool} className={TILES[tile.tool].layout}>
                <TiltCard>
                  <LocalizedLink
                    href={tile.href}
                    locale={locale}
                    className={cn(
                      "group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-border bg-surface p-6 transition-colors hover:border-accent-ink/50",
                      big && "bg-gradient-to-br from-surface via-surface to-accent/10 md:p-8",
                    )}
                  >
                    <span className="inline-flex w-fit rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent-ink">
                      {content.badge}
                    </span>
                    <ToolArt
                      tool={tile.tool}
                      className={cn("mt-5 text-accent-ink", big ? "size-40 self-center md:size-52 lg:mt-8" : "size-16")}
                    />
                    <span
                      className={cn(
                        "mt-5 block font-display font-semibold text-fg",
                        big ? "text-3xl md:text-4xl" : "text-2xl",
                      )}
                    >
                      {tile.title}
                    </span>
                    <span className="mt-2 block flex-1 text-sm leading-relaxed text-muted">{tile.text}</span>
                    <ArrowUpRight
                      className="absolute right-5 top-5 size-5 text-muted transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-ink"
                      aria-hidden
                    />
                  </LocalizedLink>
                </TiltCard>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </Container>
    </section>
  );
}
