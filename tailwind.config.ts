import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import { themeConfig, type ColorTokens } from "./src/config/theme.config";

/** `#16003B` → `22 0 59`, the channel format Tailwind needs for opacity modifiers. */
const toRgbChannels = (hex: string): string => {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)).join(" ");
};

/** CSS variable declarations (`--c-bg: 255 251 242; …`) for one theme. */
const toCssVariables = (tokens: ColorTokens): Record<string, string> =>
  Object.fromEntries(
    Object.entries(tokens).map(([name, hex]) => [`--c-${name}`, toRgbChannels(hex)]),
  );

/** Tailwind colour entries that read the theme variables, e.g. `bg-surface/80`. */
const semanticColors = Object.fromEntries(
  Object.keys(themeConfig.colors.light).map((name) => [
    name,
    `rgb(var(--c-${name}) / <alpha-value>)`,
  ]),
);

/**
 * Writes the theme tokens as CSS variables: light on `:root`, dark on `.dark`
 * (the class `next-themes` toggles). Devanagari headings use the Marathi cut of
 * Tiro on Marathi pages and the Hindi cut everywhere else.
 */
const themeVariables = plugin(({ addBase }) => {
  addBase({
    ":root": {
      ...toCssVariables(themeConfig.colors.light),
      "--font-deva": "var(--font-tiro-hi)",
    },
    ".dark": toCssVariables(themeConfig.colors.dark),
    'html[lang="mr"]': { "--font-deva": "var(--font-tiro-mr)" },
    // Tiro Devanagari has a single weight; never let the browser fake a bold
    // version of it (Cormorant's real bold weights are unaffected). Cormorant
    // defaults to old-style figures, which make prices and "10+" hard to read.
    ".font-display": { "font-synthesis-weight": "none", "font-variant-numeric": "lining-nums" },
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
      },
      fontFamily: {
        // Latin glyphs come from the first font; Devanagari falls through to the next.
        sans: ["var(--font-mukta)", "system-ui", "sans-serif"],
        display: ["var(--font-cormorant)", "var(--font-deva)", "Georgia", "serif"],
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
        // Endless horizontal scroll; the content is rendered twice, so -50% loops seamlessly.
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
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
        marquee: "marquee 60s linear infinite",
        "scroll-cue": "scroll-cue 2.2s ease-in-out infinite",
      },
    },
  },
  plugins: [themeVariables],
};

export default config;
