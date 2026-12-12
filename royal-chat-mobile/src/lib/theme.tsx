import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// "Midnight glass": deep navy/indigo ground, translucent surfaces, blue-violet accent.
const dark = {
  bg: "#0a0a26",
  bgEnd: "#16124a",
  surface: "rgba(255,255,255,0.08)",
  surfaceStrong: "rgba(255,255,255,0.13)",
  text: "#f2f3ff",
  muted: "rgba(242,243,255,0.58)",
  divider: "rgba(255,255,255,0.10)",
  accentText: "#9fb1ff",
};
const light: typeof dark = {
  bg: "#eef0ff",
  bgEnd: "#e0e3ff",
  surface: "rgba(255,255,255,0.8)",
  surfaceStrong: "rgba(255,255,255,0.95)",
  text: "#14153a",
  muted: "rgba(20,21,58,0.58)",
  divider: "rgba(20,21,58,0.10)",
  accentText: "#3a58e6",
};

export const fixed = {
  accent: "#4a6cff",
  onAccent: "#ffffff",
  online: "#2ed47a",
  grad: ["#4a6cff", "#8a4dff"] as [string, string],
  // One gradient per section of the app, matching the website.
  hues: {
    home: ["#6d5cf6", "#4a6cff"],
    chats: ["#4a6cff", "#8a4dff"],
    calls: ["#12a875", "#0c8599"],
    communities: ["#e8741b", "#d6405a"],
    live: ["#e11d55", "#e8701f"],
    updates: ["#9b33e0", "#d9347f"],
    music: ["#0e8fb8", "#5563e8"],
    ai: ["#8b3cf0", "#0e95b8"],
    gold: ["#c98500", "#cf5320"],
    settings: ["#5a68e8", "#8163e6"],
  } satisfies Record<string, [string, string]>,
  tones: {
    default: { colors: ["#6a85ff", "#9b5cff"] as [string, string], fg: "#ffffff" },
    neutral: { colors: ["#2fb8c9", "#3a7bd5"] as [string, string], fg: "#ffffff" },
    alt: { colors: ["#ff7eb3", "#ff6a4d"] as [string, string], fg: "#ffffff" },
  },
};

export const font = {
  regular: "Archivo_400Regular",
  semi: "Archivo_600SemiBold",
  heavy: "Archivo_800ExtraBold",
};

type Mode = "light" | "dark";
type ThemeCtx = { mode: Mode; colors: typeof dark; setMode: (m: Mode) => void };
const Ctx = createContext<ThemeCtx | null>(null);
const KEY = "royal-theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>("dark");

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === "light" || v === "dark") setModeState(v);
      })
      .catch(() => {});
  }, []);

  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    AsyncStorage.setItem(KEY, m).catch(() => {});
  }, []);

  const value = useMemo(() => ({ mode, colors: mode === "dark" ? dark : light, setMode }), [mode, setMode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTheme must be used inside ThemeProvider");
  return v;
}
