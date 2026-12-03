import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

// Telegram-style chat backgrounds: gradients, some with a faint pattern of little icons over them.
export const WALLPAPERS = [
  { id: "midnight", label: "Midnight", colors: ["#070b24", "#070b24"], doodle: false },
  { id: "doodle", label: "Doodle", colors: ["#0c1233", "#151b52"], doodle: true },
  { id: "doodle-violet", label: "Violet doodle", colors: ["#1b0f3d", "#3a1a73"], doodle: true },
  { id: "aurora", label: "Aurora", colors: ["#0f2027", "#2c5364"], doodle: false },
  { id: "ocean", label: "Ocean", colors: ["#031a38", "#07507a"], doodle: true },
  { id: "sunset", label: "Sunset", colors: ["#2b1055", "#d4507a"], doodle: false },
  { id: "forest", label: "Forest", colors: ["#07231c", "#14503c"], doodle: true },
  { id: "plain", label: "Plain", colors: ["#0a0d20", "#0a0d20"], doodle: false },
] as const;
export type Wallpaper = (typeof WALLPAPERS)[number];

const KEY = "royal-wallpaper";
const listeners = new Set<(id: string) => void>();

export async function setWallpaper(id: string) {
  await AsyncStorage.setItem(KEY, id).catch(() => {});
  listeners.forEach((l) => l(id));
}

export function useWallpaper(): Wallpaper {
  const [id, setId] = useState("doodle");
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => v && setId(v))
      .catch(() => {});
    listeners.add(setId);
    return () => {
      listeners.delete(setId);
    };
  }, []);
  return WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[1];
}
