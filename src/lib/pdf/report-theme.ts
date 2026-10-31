import type { CSSProperties } from "react";
import { themeConfig } from "@/config/theme.config";

/** `#16003B` → `22 0 59` (the channel format the theme variables use). */
const channels = (hex: string): string => {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)).join(" ");
};

/**
 * The light theme's colour variables as inline style. PDF reports set this on
 * their root so they always print light, even when the visitor uses dark mode.
 */
export const lightThemeStyle = Object.fromEntries(
  Object.entries(themeConfig.colors.light).map(([name, hex]) => [`--c-${name}`, channels(hex)]),
) as CSSProperties;

/** Fixed light-theme colours for charts and rings drawn in PDF reports. */
export const reportPalette = {
  surface: themeConfig.colors.light.surface,
  subtle: themeConfig.colors.light.subtle,
  line: `rgba(${channels(themeConfig.colors.light["accent-ink"]).replaceAll(" ", ", ")}, 0.6)`,
  text: themeConfig.colors.light.fg,
  muted: themeConfig.colors.light.muted,
  accent: themeConfig.colors.light["accent-ink"],
  border: themeConfig.colors.light.border,
  gold: themeConfig.brand.gold,
} as const;
