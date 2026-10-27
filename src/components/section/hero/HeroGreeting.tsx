"use client";

import { useMe } from "@/hooks/use-me";
import { fillTemplate } from "@/lib/format";

type HeroGreetingProps = {
  /** The usual line (brand name), shown to everyone else and before the page loads. */
  eyebrow: string;
  /** "Namaste, {name}…" for a signed-in visitor. */
  greeting?: string;
};

/** The hero's small top line: greets a signed-in visitor by name, otherwise the brand. */
export function HeroGreeting({ eyebrow, greeting }: HeroGreetingProps) {
  const me = useMe();
  return <>{me?.firstName && greeting ? fillTemplate(greeting, { name: me.firstName }) : eyebrow}</>;
}
