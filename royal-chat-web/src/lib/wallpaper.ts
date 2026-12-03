import { useSyncExternalStore } from "react";

// Telegram-style chat backgrounds. The "doodle" ones add a faint pattern of little icons over the gradient.
export const WALLPAPERS = [
  { id: "midnight", label: "Midnight" },
  { id: "doodle", label: "Doodle" },
  { id: "doodle-violet", label: "Violet doodle" },
  { id: "aurora", label: "Aurora" },
  { id: "ocean", label: "Ocean" },
  { id: "sunset", label: "Sunset" },
  { id: "forest", label: "Forest" },
  { id: "plain", label: "Plain" },
] as const;
export type WallpaperId = (typeof WALLPAPERS)[number]["id"];

const KEY = "royal-wallpaper";
const listeners = new Set<() => void>();

export function setWallpaper(id: WallpaperId) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* it just won't persist */
  }
  listeners.forEach((l) => l());
}

export function useWallpaper(): WallpaperId {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      window.addEventListener("storage", cb);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => {
      const v = localStorage.getItem(KEY);
      return (WALLPAPERS.some((w) => w.id === v) ? v : "doodle") as WallpaperId;
    },
    () => "doodle" as WallpaperId,
  );
}
