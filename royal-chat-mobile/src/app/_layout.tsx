import {
  Archivo_400Regular,
  Archivo_600SemiBold,
  Archivo_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/archivo";
import * as Notifications from "expo-notifications";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import CallProvider from "@/components/CallProvider";
import { KeysProvider } from "@/lib/keys";
import { registerForPush } from "@/lib/push";
import { SessionProvider, useSession } from "@/lib/session";
import { ThemeProvider, useTheme } from "@/lib/theme";

function Shell() {
  const { mode, colors } = useTheme();
  const { token } = useSession();
  const router = useRouter();

  // Register for push once signed in; tapping a notification opens that chat.
  useEffect(() => {
    if (token) void registerForPush(token);
  }, [token]);
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const data = r.notification.request.content.data as { conversationId?: string; call?: string } | undefined;
      // A call rings on its own screen once the app is open (a conference has no chat to go to).
      if (data?.conversationId && data.call !== "1") router.push(`/chat/${data.conversationId}`);
    });
    return () => sub.remove();
  }, [router]);

  return (
    <>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ Archivo_400Regular, Archivo_600SemiBold, Archivo_800ExtraBold });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <KeysProvider>
            <CallProvider>
              <Shell />
            </CallProvider>
          </KeysProvider>
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
