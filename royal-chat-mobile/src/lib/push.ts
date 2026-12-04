import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./api";

// Show alerts even while the app is open (the server skips users who are actively online, so this is rare).
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/**
 * Asks for notification permission and registers this phone's Expo push token with the server.
 * Android also needs a Firebase (FCM) config baked into the build; without it this quietly does nothing.
 */
export async function registerForPush(token: string): Promise<void> {
  try {
    if (!Device.isDevice) return;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("messages", { name: "Messages", importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 100, 200] });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return;
    if (Platform.OS === "android") {
      // Our own server sends to Google's free Firebase Cloud Messaging with this device token.
      const dev = await Notifications.getDevicePushTokenAsync();
      if (typeof dev.data === "string") {
        await api("/push", { token, body: { kind: "fcm", token: dev.data } });
        return;
      }
    }
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await api("/push", { token, body: { kind: "expo", token: data } });
  } catch {
    /* no FCM credentials yet, or the user declined: the app still works with in-app refresh */
  }
}
