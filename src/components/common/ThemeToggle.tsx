"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useIsClient } from "@/hooks/use-is-client";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";

type ThemeToggleProps = {
  labels: UiDictionary["theme"];
  className?: string;
};

/**
 * One button that switches between light and dark.
 *
 * Until the visitor clicks, the site is dark on laptops and light on phones
 * and tablets (see `Providers`);
 * `resolvedTheme` is the theme showing now. The icon
 * shows the theme a click switches to, and is picked with `dark:` classes so it
 * is right on the first paint, before React loads.
 */
export function ThemeToggle({ labels, className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const isClient = useIsClient();
  const isDark = resolvedTheme === "dark";
  // The resolved theme is only known in the browser; use the generic label until then.
  const label = isClient ? (isDark ? labels.toLight : labels.toDark) : labels.label;

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-full text-fg transition-colors",
        "hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
    >
      <Moon className="size-5 dark:hidden" aria-hidden />
      <Sun className="hidden size-5 dark:block" aria-hidden />
    </button>
  );
}
