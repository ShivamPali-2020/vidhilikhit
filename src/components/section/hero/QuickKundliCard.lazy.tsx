"use client";

import dynamic from "next/dynamic";

/**
 * The Quick Kundli card in its own chunk: still rendered into the page's HTML, but its code
 * downloads only on pages that show it (the section registry is shared by every page).
 */
export const QuickKundliCardLazy = dynamic(() => import("./QuickKundliCard").then((m) => m.QuickKundliCard));
