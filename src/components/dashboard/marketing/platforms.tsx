import { Link2, Mail, MessageCircle, QrCode } from "lucide-react";
import type { LinkPlatform } from "@/types";
import { cn } from "@/lib/utils/cn";

/**
 * Each platform's look on the Marketing page: its own colour (Instagram's
 * gradient, YouTube red, WhatsApp green, Google blue, gold for print, indigo
 * for email) on the card's band and its mark.
 */
export const PLATFORM_STYLE: Record<LinkPlatform, { band: string; mark: string; soft: string }> = {
  instagram: { band: "bg-gradient-to-r from-[#feda75] via-[#d62976] to-[#4f5bd5]", mark: "bg-gradient-to-br from-[#feda75] via-[#d62976] to-[#4f5bd5] text-white", soft: "bg-[#d62976]/10" },
  facebook: { band: "bg-[#1877F2]", mark: "bg-[#1877F2] text-white", soft: "bg-[#1877F2]/10" },
  youtube: { band: "bg-[#FF0000]", mark: "bg-[#FF0000] text-white", soft: "bg-[#FF0000]/10" },
  whatsapp: { band: "bg-[#25D366]", mark: "bg-[#25D366] text-white", soft: "bg-[#25D366]/10" },
  google: { band: "bg-gradient-to-r from-[#4285F4] via-[#34A853] to-[#FBBC05]", mark: "bg-white text-[#4285F4] ring-1 ring-border", soft: "bg-[#4285F4]/10" },
  print: { band: "bg-brand-gold", mark: "bg-brand-gold text-brand-indigo", soft: "bg-brand-gold/15" },
  email: { band: "bg-brand-indigo", mark: "bg-brand-indigo text-brand-gold", soft: "bg-brand-indigo/10" },
  other: { band: "bg-primary", mark: "bg-primary text-on-primary", soft: "bg-primary/10" },
};

/** Simple drawn marks (lucide has no brand icons), 24 × 24. */
function Glyph({ platform, className }: { platform: LinkPlatform; className?: string }) {
  const props = { viewBox: "0 0 24 24", className, "aria-hidden": true } as const;
  if (platform === "instagram")
    return (
      <svg {...props} fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  if (platform === "facebook")
    return (
      <svg {...props} fill="currentColor">
        <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.5V21h3Z" />
      </svg>
    );
  if (platform === "youtube")
    return (
      <svg {...props} fill="currentColor">
        <path d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" />
      </svg>
    );
  if (platform === "google")
    return (
      <svg {...props}>
        <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" />
        <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
        <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
        <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6Z" />
      </svg>
    );
  const Icon = platform === "whatsapp" ? MessageCircle : platform === "print" ? QrCode : platform === "email" ? Mail : Link2;
  return <Icon className={className} aria-hidden />;
}

/** A platform's mark in its colour. */
export function PlatformMark({ platform, size = "md", className }: { platform: LinkPlatform; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "size-14 rounded-2xl" : size === "sm" ? "size-8 rounded-xl" : "size-10 rounded-2xl";
  const glyph = size === "lg" ? "size-7" : size === "sm" ? "size-4" : "size-5";
  return (
    <span className={cn("grid shrink-0 place-items-center shadow-sm", box, PLATFORM_STYLE[platform].mark, className)}>
      <Glyph platform={platform} className={glyph} />
    </span>
  );
}
