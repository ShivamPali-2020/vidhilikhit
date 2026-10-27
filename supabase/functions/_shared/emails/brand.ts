import { themeConfig } from "../../../../src/config/theme.config.ts";

/**
 * Brand facts for emails. Colours come from the site's theme; the contact
 * details repeat `src/config/site.config.ts` (which the backend can't import),
 * and `emails.test.ts` checks the two stay the same.
 */
export const EMAIL_BRAND = {
  colors: {
    indigo: themeConfig.brand.indigo,
    gold: themeConfig.brand.gold,
    ivory: themeConfig.brand.ivory,
    lavender: themeConfig.brand.lavender,
    whatsapp: themeConfig.brand.whatsapp,
    surface: themeConfig.colors.light.surface,
    subtle: themeConfig.colors.light.subtle,
    fg: themeConfig.colors.light.fg,
    muted: themeConfig.colors.light.muted,
    border: themeConfig.colors.light.border,
    primary: themeConfig.colors.light.primary,
    accentInk: themeConfig.colors.light["accent-ink"],
  },
  whatsapp: "918329559951",
} as const;

/** Fonts every email uses; Latin first, then faces phones use for Devanagari. */
export const EMAIL_FONTS = {
  display: "'Plus Jakarta Sans','Poppins','Segoe UI',Arial,Helvetica,sans-serif",
  body: "'Poppins','Segoe UI',Arial,Helvetica,'Noto Sans Devanagari',sans-serif",
} as const;

/** Escapes text for HTML (names and emails come from visitors). */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);

/** Fills `{key}` placeholders. */
export const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
