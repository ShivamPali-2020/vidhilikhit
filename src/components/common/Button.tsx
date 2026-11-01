import type { ComponentProps } from "react";
import { isPathOn } from "@/lib/navigation";
import { cn } from "@/lib/utils/cn";
import { LocalizedLink } from "./LocalizedLink";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition duration-300 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary shadow-[0_10px_30px_-12px_rgb(var(--c-primary)/0.7)] " +
    "hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-14px_rgb(var(--c-primary)/0.8)] active:translate-y-0",
  secondary:
    "border border-border bg-surface/70 text-fg backdrop-blur hover:-translate-y-0.5 hover:border-accent-ink/50",
  ghost: "text-fg hover:bg-subtle",
};

const sizes: Record<ButtonSize, string> = {
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-7 text-base",
};

type StyleProps = { variant?: ButtonVariant; size?: ButtonSize };

/** Class names for a button look; use when the element can't be `ButtonLink` or `Button`. */
export const buttonClasses = ({ variant = "primary", size = "md" }: StyleProps = {}): string =>
  cn(base, variants[variant], sizes[size]);

type ButtonLinkProps = ComponentProps<typeof LocalizedLink> & StyleProps;

/** A link styled as a button (most calls to action are links). */
export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  // A button to a page switched off in the dashboard isn't shown.
  if (!isPathOn(props.href)) return null;
  return <LocalizedLink className={cn(buttonClasses({ variant, size }), className)} {...props} />;
}

type ButtonProps = ComponentProps<"button"> & StyleProps;

/** A real `<button>` for actions that don't navigate. */
export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonClasses({ variant, size }), className)} {...props} />;
}
