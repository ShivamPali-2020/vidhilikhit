"use client";

import dynamic from "next/dynamic";

/** The account view in its own chunk, so only the account page downloads it (and supabase-js with it). */
export const AccountViewLazy = dynamic(() => import("./AccountView").then((m) => m.AccountView));
