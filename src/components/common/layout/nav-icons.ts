import { CalendarDays, Heart, House, ShieldCheck, Sparkles, Sun, User, type LucideIcon } from "lucide-react";
import type { NavIcon } from "@/types";

/** Lucide icon for each navigation icon name (`navigation.config.ts`). */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  home: House,
  sparkles: Sparkles,
  sun: Sun,
  calendar: CalendarDays,
  user: User,
  heart: Heart,
  shield: ShieldCheck,
};
