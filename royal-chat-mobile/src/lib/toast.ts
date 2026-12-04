import { useCallback, useState } from "react";
import { Platform, ToastAndroid } from "react-native";

/** Shows a short floating message (Android toast). The inline message stays too. */
export function toast(text: string) {
  if (text && Platform.OS === "android") ToastAndroid.showWithGravity(text, ToastAndroid.SHORT, ToastAndroid.BOTTOM);
}

/** Like useState(""), but every new message is also shown as a toast so a "Saved" is seen even when scrolled away. */
export function useToastState(): [string, (m: string) => void] {
  const [msg, set] = useState("");
  const setMsg = useCallback((m: string) => {
    set(m);
    toast(m);
  }, []);
  return [msg, setMsg];
}
