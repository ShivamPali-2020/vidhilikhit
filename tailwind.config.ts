import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import { themeConfig, type ChartTokens, type ColorTokens } from "./src/config/theme.config";

/** `#16003B` → `22 0 59`, the channel format Tailwind needs for opacity modifiers. */
const toRgbChannels = (hex: string): string => {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)).join(" ");
};

/** CSS variable declarations (`--c-bg: 255 251 242; …`) for one theme. */
const toCssVariables = (tokens: ColorTokens, chart: ChartTokens): Record<string, string> => ({
  ...Object.fromEntries(Object.entries(tokens).map(([name, hex]) => [`--c-${name}`, toRgbChannels(hex)])),
  ...Object.fromEntries(Object.entries(chart).map(([name, hex]) => [`--c-chart-${name}`, toRgbChannels(hex)])),
});

/** Tailwind colour entries that read the theme variables, e.g. `bg-surface/80`. */
const semanticColors = Object.fromEntries(
  Object.keys(themeConfig.colors.light).map((name) => [
    name,
    `rgb(var(--c-${name}) / <alpha-value>)`,
  ]),
);

/** Chart colours (Insights), e.g. `bg-chart-1`, `bg-chart-phase-4`; ECharts reads the same variables. */
const chartColors = Object.fromEntries(
  Object.keys(themeConfig.chart.light).map((name) => [name, `rgb(var(--c-chart-${name}) / <alpha-value>)`]),
);

/**
 * Writes the theme tokens as CSS variables: light on `:root`, dark on `.dark`
 * (the class `next-themes` toggles).
 */
const themeVariables = plugin(({ addBase }) => {
  addBase({
    ":root": toCssVariables(themeConfig.colors.light, themeConfig.chart.light),
    ".dark": toCssVariables(themeConfig.colors.dark, themeConfig.chart.dark),
    // Poppins ships 400–600 only; never let the browser fake a heavier weight
    // for Devanagari headings (Jakarta's own weights are unaffected).
    ".font-display": { "font-synthesis-weight": "none" },
    // Tight tracking suits Latin headings but runs Devanagari words together.
    'html:not([lang="en"]) .tracking-tight': { "letter-spacing": "normal" },
  });
});

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ...semanticColors,
        brand: themeConfig.brand,
        graha: themeConfig.graha,
        chart: chartColors,
      },
      fontFamily: {
        // Latin glyphs come from the first font; Devanagari falls through to the next.
        sans: ["var(--font-poppins)", "system-ui", "sans-serif"],
        display: ["var(--font-jakarta)", "var(--font-poppins)", "system-ui", "sans-serif"],
      },
      keyframes: {
        twinkle: {
          "0%, 100%": { opacity: "0.25" },
          "50%": { opacity: "1" },
        },
        orbit: {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        shimmer: {
          from: { backgroundPosition: "200% 0" },
          to: { backgroundPosition: "-200% 0" },
        },
        // Above-the-fold entrance. Pure CSS so it starts on first paint, before
        // JavaScript loads (keeps the hero fast); below-the-fold uses Framer Motion.
        rise: {
          from: { opacity: "0", transform: "translateY(14px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        // Like `rise` but without the fade: for the page's main heading, so the
        // browser counts it as painted at once (fading from opacity 0 delays LCP).
        settle: {
          from: { transform: "translateY(14px)" },
          to: { transform: "translateY(0)" },
        },
        // A line drawing itself (SVG path with pathLength="1" and stroke-dasharray 1).
        draw: {
          from: { strokeDashoffset: "1" },
          to: { strokeDashoffset: "0" },
        },
        // An arrow leaning on towards the next step (journey).
        nudge: {
          "0%, 100%": { transform: "translateX(0)" },
          "50%": { transform: "translateX(3px)" },
        },
        // A soft gold ring breathing out from a tile (journey's last step).
        halo: {
          "0%": { boxShadow: `0 0 0 0 rgb(${toRgbChannels(themeConfig.brand.gold)} / 0.5)` },
          "70%, 100%": { boxShadow: `0 0 0 14px rgb(${toRgbChannels(themeConfig.brand.gold)} / 0)` },
        },
        // The menu sheet: up from the bottom on phones, in from the right on tablets.
        "sheet-up": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
        "sheet-left": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        // The header logo's mandala opening out on arrival: small and turned back, overshooting, then settling.
        bloom: {
          "0%": { opacity: "0", transform: "scale(0.3) rotate(-150deg)" },
          "60%": { opacity: "1", transform: "scale(1.08) rotate(12deg)" },
          "100%": { opacity: "1", transform: "scale(1) rotate(0deg)" },
        },
        // The logo's name rising into place from below its own line (SVG user units).
        "logo-name": {
          from: { transform: "translateY(480px)" },
          to: { transform: "translateY(0)" },
        },
        // The tagline under the name sliding in from the left (SVG user units).
        "logo-line": {
          from: { opacity: "0", transform: "translateX(-220px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        // A band of gold light crossing the logo, then resting off to the right until the next pass.
        "logo-sweep": {
          "0%": { transform: "translateX(0)" },
          "18%, 100%": { transform: "translateX(5000px)" },
        },
        // The same light crossing once, on hover (a different name, so hovering starts it afresh).
        "logo-sweep-once": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(5000px)" },
        },
        // Hero's "scroll down" cue.
        "scroll-cue": {
          "0%": { opacity: "0", transform: "translateY(-4px)" },
          "40%": { opacity: "1" },
          "100%": { opacity: "0", transform: "translateY(10px)" },
        },
      },
      animation: {
        rise: "rise 0.9s cubic-bezier(0.22, 1, 0.36, 1) both",
        settle: "settle 0.9s cubic-bezier(0.22, 1, 0.36, 1) both",
        twinkle: "twinkle 3.2s ease-in-out infinite",
        "orbit-slow": "orbit 120s linear infinite",
        "orbit-slower": "orbit 240s linear infinite",
        float: "float 6s ease-in-out infinite",
        shimmer: "shimmer 6s linear infinite",
        "orbit-inner": "orbit 70s linear infinite",
        "orbit-middle": "orbit 110s linear infinite",
        // Rahu and Ketu move backwards through the zodiac, so their ring turns the other way.
        "orbit-outer": "orbit 170s linear infinite reverse",
        "scroll-cue": "scroll-cue 2.2s ease-in-out infinite",
        bloom: "bloom 1.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        // The header logo's mandala, turning all the while: slow, but clearly moving.
        "logo-turn": "orbit 24s linear infinite",
        "logo-name": "logo-name 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.35s both",
        "logo-line": "logo-line 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.8s both",
        // Every 9 s after the opening; once, quicker, on hover.
        "logo-sweep": "logo-sweep 9s ease-in-out 1.6s infinite both",
        "logo-sweep-once": "logo-sweep-once 1.1s ease-in-out both",
        draw: "draw 1.1s cubic-bezier(0.65, 0, 0.35, 1) 0.6s both",
        nudge: "nudge 1.8s ease-in-out infinite",
        halo: "halo 2.6s ease-out infinite",
        "sheet-up": "sheet-up 0.38s cubic-bezier(0.22, 1, 0.36, 1) both",
        "sheet-left": "sheet-left 0.38s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [themeVariables],
};

export default config;
