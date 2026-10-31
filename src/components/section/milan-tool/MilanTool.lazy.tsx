"use client";

import dynamic from "next/dynamic";

/**
 * The Kundli Milan tool in its own chunk: still rendered into the page's HTML, but its code
 * downloads only on pages that show it (the section registry is shared by every page).
 */
export const MilanToolLazy = dynamic(() => import("./MilanTool").then((m) => m.MilanTool));
