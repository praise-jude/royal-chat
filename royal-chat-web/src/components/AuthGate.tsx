"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, type Me } from "@/lib/api";

type Auth = { me: Me; logout: () => Promise<void> };
const Ctx = createContext<Auth | null>(null);

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthGate");
  return v;
}

/** Wraps the signed-in app: loads the current user, or sends visitors to /welcome. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    api<{ user: Me }>("/me")
      .then((r) => setMe(r.user))
      .catch(() => router.replace("/welcome"))
      .finally(() => setChecked(true));
  }, [router]);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST", body: {} }).catch(() => {});
    router.replace("/welcome");
  }, [router]);

  if (!checked || !me) return <div className="boot" aria-busy="true" />;
  return <Ctx.Provider value={{ me, logout }}>{children}</Ctx.Provider>;
}
