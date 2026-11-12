"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useIsClient } from "@/hooks/use-is-client";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";

type ThemeToggleProps = {
  labels: UiDictionary["theme"];
  look?: "icon" | "segmented";
  className?: string;
};

/**
 * Switches between light and dark themes.
 *
 * Until the visitor clicks, the site is dark on laptops and light on phones
 * and tablets (see `Providers`); `resolvedTheme` is the theme showing now.
 * Both looks drive active styling via `dark:` classes so the first paint before
 * React hydrates always matches the active theme.
 */
export function ThemeToggle({ labels, look = "icon", className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const isClient = useIsClient();
  const isDark = resolvedTheme === "dark";
  // The resolved theme is only known in the browser; use the generic label until then.
  const label = isClient ? (isDark ? labels.toLight : labels.toDark) : labels.label;

  if (look === "segmented") {
    return (
      <div role="group" aria-label={labels.label} className={cn("inline-flex items-center gap-1 rounded-full bg-subtle p-1", className)}>
        <button
          type="button"
          onClick={() => setTheme("light")}
          aria-pressed={isClient ? !isDark : undefined}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            "bg-surface text-fg shadow-sm dark:bg-transparent dark:text-muted dark:shadow-none dark:hover:text-fg",
          )}
        >
          <Sun className="size-3.5 text-accent-ink dark:text-current" aria-hidden />
          {labels.light}
        </button>
        <button
          type="button"
          onClick={() => setTheme("dark")}
          aria-pressed={isClient ? isDark : undefined}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            "text-muted hover:text-fg dark:bg-surface dark:text-fg dark:shadow-sm",
          )}
        >
          <Moon className="size-3.5 dark:text-accent-ink" aria-hidden />
          {labels.dark}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-full text-fg transition-colors sm:size-10",
        "hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
    >
      <Moon className="size-4 dark:hidden sm:size-5" aria-hidden />
      <Sun className="hidden size-4 text-accent-ink dark:block sm:size-5" aria-hidden />
    </button>
  );
}
