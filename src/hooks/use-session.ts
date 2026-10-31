"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

/** Whether someone is signed in on this device. "loading" until supabase-js has checked. */
export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; session: Session };

/**
 * The visitor's sign-in state, kept current: signing in or out in another tab,
 * a token refresh, or the return from Google all update it.
 */
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const show = (session: Session | null) => {
      if (active) setState(session ? { status: "signed-in", session } : { status: "signed-out" });
    };
    void getSupabase().then(async (supabase) => {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => show(session));
      unsubscribe = () => data.subscription.unsubscribe();
      show((await supabase.auth.getSession()).data.session);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return state;
}
