import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { forgetThisPhone, listenForTaps, registerForReminders } from "./notifications";
import { supabase } from "./supabase";
import type { Me } from "./types";
import { forgetPurchasesUser } from "./purchases";

type Ctx = {
  ready: boolean;
  session: Session | null;
  me: Me | null;
  meError: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

// Keeps track of who is signed in and what the API says about them.
export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [meError, setMeError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setMe(null);
      return;
    }
    try {
      const next = await api<Me>("/api/v1/me");
      setMe(next);
      setMeError(null);
      if (next.role !== "none" && next.role !== "admin") registerForReminders().catch(() => undefined);
    } catch (e) {
      setMeError(e instanceof Error ? e.message : "Couldn't load your account.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await refresh();
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void refresh();
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [refresh]);

  useEffect(() => listenForTaps(), []);

  const signOut = useCallback(async () => {
    await forgetThisPhone();
    await forgetPurchasesUser();
    await supabase.auth.signOut();
    setMe(null);
  }, []);

  return (
    <SessionContext.Provider value={{ ready, session, me, meError, refresh, signOut }}>{children}</SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside SessionProvider");
  return ctx;
}

// Where each kind of user belongs.
export function homeFor(me: Me | null, signedIn: boolean) {
  if (!signedIn) return "/welcome" as const;
  if (!me || me.role === "none") return "/setup" as const;
  if (me.role === "parent") return "/parent" as const;
  if (me.role === "student" || me.role === "adult") {
    if (me.needsTutor) return "/learn/tutor" as const;
    return "/learn" as const;
  }
  return "/admin-on-web" as const;
}
