import {
  Blend,
  BriefcaseBusiness,
  Gem,
  HeartHandshake,
  House,
  MessageCircleQuestion,
  Orbit,
  ScrollText,
  Store,
  type LucideIcon,
} from "lucide-react";
import type { ServiceIconName } from "@/types";

const ICONS: Record<ServiceIconName, LucideIcon> = {
  chart: Orbit,
  briefcase: BriefcaseBusiness,
  heart: HeartHandshake,
  scroll: ScrollText,
  rings: Blend,
  gem: Gem,
  question: MessageCircleQuestion,
  store: Store,
  home: House,
};

type ServiceIconProps = { name: ServiceIconName; className?: string };

/** The icon for a consultation (chosen in `services.config.ts`). Decorative. */
export function ServiceIcon({ name, className }: ServiceIconProps) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden />;
}
