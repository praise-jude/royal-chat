import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, tokenStore, type Me } from "./api";

type Session = {
  ready: boolean;
  me: Me | null;
  token: string | null;
  signIn: (mode: "login" | "register", fields: { username: string; password: string; displayName?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  /** Use a session that already exists (switching between linked accounts). */
  adopt: (token: string, user: Me) => Promise<void>;
  /** Finish a password reset: the server checks the texted code, sets the new password and signs this phone in. */
  resetPassword: (fields: { identifier: string; code: string; password: string }) => Promise<void>;
  /** Reload my profile (name, about, photo) after editing it. */
  refreshMe: () => Promise<void>;
  /** Phone sign-up: POST the verified code; the server returns a session for a new or existing account. */
  signInWithPhone: (fields: { phone: string; code: string; displayName?: string }) => Promise<void>;
  /** Email sign-up or sign-in: POST the code we emailed; the server returns a session. */
  signInWithEmailCode: (mode: "signup" | "login", fields: { email: string; code: string }) => Promise<void>;
};
const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [token, setToken] = useState<string | null>(null);

  // Restore a saved session on launch; an expired or revoked token just means "signed out".
  useEffect(() => {
    (async () => {
      try {
        const saved = await tokenStore.get();
        if (saved) {
          const r = await api<{ user: Me }>("/me", { token: saved });
          setToken(saved);
          setMe(r.user);
        }
      } catch (e) {
        if ((e as { status?: number }).status === 401) await tokenStore.clear();
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const signIn = useCallback<Session["signIn"]>(async (mode, fields) => {
    const r = await api<{ token: string; user: Me }>(mode === "register" ? "/auth/register" : "/auth/login", { body: fields });
    await tokenStore.set(r.token);
    setToken(r.token);
    setMe(r.user);
  }, []);

  const signInWithPhone = useCallback<Session["signInWithPhone"]>(async (fields) => {
    const r = await api<{ token: string; user: Me }>("/auth/phone/verify", { body: fields });
    await tokenStore.set(r.token);
    setToken(r.token);
    setMe(r.user);
  }, []);

  const signInWithEmailCode = useCallback<Session["signInWithEmailCode"]>(async (mode, fields) => {
    const r = await api<{ token: string; user: Me }>(mode === "signup" ? "/auth/email/verify" : "/auth/email/login/verify", { body: fields });
    await tokenStore.set(r.token);
    setToken(r.token);
    setMe(r.user);
  }, []);

  const adopt = useCallback<Session["adopt"]>(async (t, user) => {
    await tokenStore.set(t);
    setToken(t);
    setMe(user);
  }, []);

  const resetPassword = useCallback<Session["resetPassword"]>(async (fields) => {
    const r = await api<{ token: string; user: Me }>("/auth/reset/finish", { body: fields });
    await tokenStore.set(r.token);
    setToken(r.token);
    setMe(r.user);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!token) return;
    const r = await api<{ user: Me }>("/me", { token }).catch(() => null);
    if (r) setMe(r.user);
  }, [token]);

  const signOut = useCallback(async () => {
    if (token) await api("/auth/logout", { token, body: {} }).catch(() => {});
    await tokenStore.clear();
    setToken(null);
    setMe(null);
  }, [token]);

  const value = useMemo(() => ({ ready, me, token, signIn, signOut, refreshMe, adopt, resetPassword, signInWithPhone, signInWithEmailCode }), [ready, me, token, signIn, signOut, refreshMe, adopt, resetPassword, signInWithPhone, signInWithEmailCode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}
