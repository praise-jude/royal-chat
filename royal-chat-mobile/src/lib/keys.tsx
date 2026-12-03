import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { setupKeys, type KeyState } from "@/lib/e2e";
import { useSession } from "@/lib/session";

const Ctx = createContext<{ state: KeyState | null; setState: (s: KeyState) => void }>({ state: null, setState: () => {} });
export const useKeys = () => useContext(Ctx);

/** Creates or loads this phone's encryption key as soon as someone is signed in. */
export function KeysProvider({ children }: { children: ReactNode }) {
  const { me, token } = useSession();
  const [state, setState] = useState<KeyState | null>(null);
  useEffect(() => {
    if (!me || !token) return;
    let live = true;
    setupKeys(me.id, token)
      .then((s) => live && setState(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [me, token]);
  const value = useMemo(() => ({ state, setState }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
