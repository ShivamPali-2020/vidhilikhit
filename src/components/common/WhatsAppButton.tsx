import { MessageCircle } from "lucide-react";
import { whatsappHref } from "@/lib/booking";
import { cn } from "@/lib/utils/cn";

type WhatsAppButtonProps = {
  /** Accessible name and tooltip, e.g. "Chat with Siddhesh on WhatsApp". */
  label: string;
  /** Message typed in advance when the chat opens. */
  message: string;
  /** Lift the button above the mobile tab bar when it is shown. */
  aboveTabBar: boolean;
};

/**
 * Floating WhatsApp button, bottom-right on every page. Slides in after a
 * moment (CSS, so it works before JavaScript loads) with a soft pulse ring.
 */
export function WhatsAppButton({ label, message, aboveTabBar }: WhatsAppButtonProps) {
  return (
    <a
      href={whatsappHref(message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn(
        "group fixed right-4 z-30 inline-flex size-14 items-center justify-center rounded-full bg-brand-whatsapp text-white shadow-lg shadow-black/20 transition-transform duration-300 hover:scale-105",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        "motion-safe:animate-rise motion-safe:[animation-delay:1.2s] sm:right-6",
        aboveTabBar ? "bottom-24 md:bottom-6" : "bottom-5 sm:bottom-6",
      )}
    >
      <span className="absolute inset-0 rounded-full bg-brand-whatsapp/60 motion-safe:animate-ping motion-safe:[animation-duration:2.6s] motion-safe:[animation-iteration-count:3]" />
      <MessageCircle className="relative size-7" aria-hidden />
    </a>
  );
}
