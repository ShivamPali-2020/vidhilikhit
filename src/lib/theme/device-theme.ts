/**
 * The theme a device starts with (docs/design-system/SKILL.md → Themes):
 * dark on laptops and desktops, light on phones and tablets. A visitor's own
 * pick with `ThemeToggle` always wins.
 */

/** Where `next-themes` keeps the theme (its default `storageKey`). */
export const THEME_KEY = "theme";

/** A laptop or desktop: a wide screen with a mouse or trackpad (phones and tablets are touch first). */
export const LAPTOP_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

/**
 * Runs in `<head>`, before `next-themes`' own script and the first paint. On a
 * device's first visit (nothing saved yet) it saves that device's starting
 * theme, which `next-themes` then applies like a saved pick; after that the
 * device keeps it until the visitor switches. Without storage (blocked), the
 * site stays light.
 */
export const deviceThemeScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t!=="light"&&t!=="dark"){t=window.matchMedia(${JSON.stringify(LAPTOP_QUERY)}).matches?"dark":"light";localStorage.setItem(${JSON.stringify(THEME_KEY)},t)}if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}`;
