import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { fixed, useTheme } from "@/lib/theme";
import { useSession } from "@/lib/session";
import { Button, Grad, Screen, T, inputStyle } from "@/components/ui";

type Step = "welcome" | "register" | "login";

function Field({ label, ...rest }: { label: string } & React.ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <T semi size={13}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        selectionColor={fixed.accent}
        style={inputStyle(colors)}
        {...rest}
      />
    </View>
  );
}

export default function Welcome() {
  const router = useRouter();
  const { colors } = useTheme();
  const { signIn } = useSession();
  const [step, setStep] = useState<Step>("welcome");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const go = (s: Step) => {
    setStep(s);
    setError("");
  };

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await signIn(step === "register" ? "register" : "login", {
        username: username.trim().toLowerCase(),
        password,
        displayName: step === "register" ? displayName.trim() : undefined,
      });
      router.replace("/chats");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const ready =
    username.trim().length >= 3 && password.length >= (step === "register" ? 8 : 1) && (step === "login" || !!displayName.trim());

  return (
    <Screen edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          {step === "welcome" ? (
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 14 }}>
              <Grad style={{ width: 88, height: 88, borderRadius: 28, alignItems: "center", justifyContent: "center" }}>
                <T heavy size={38} style={{ color: fixed.onAccent }}>
                  R
                </T>
              </Grad>
              <T heavy size={34}>
                Royal Chat
              </T>
              <T muted style={{ textAlign: "center", marginBottom: 12 }}>
                Messaging built for the world. Private, fast, and yours.
              </T>
              <Button label="Create an account" onPress={() => go("register")} style={{ alignSelf: "stretch" }} />
              <Button label="I already have an account" kind="secondary" onPress={() => go("login")} style={{ alignSelf: "stretch" }} />
            </View>
          ) : (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go("welcome")} hitSlop={8}>
                <ArrowLeft size={24} color={colors.text} />
              </Pressable>
              <T heavy size={26}>
                {step === "register" ? "Create your account" : "Welcome back"}
              </T>
              {step === "register" && (
                <Field label="Display name" value={displayName} onChangeText={setDisplayName} placeholder="Amara Chen" maxLength={60} />
              )}
              <Field
                label="Username"
                value={username}
                onChangeText={(v) => setUsername(v.toLowerCase())}
                placeholder="amara.chen"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder={step === "register" ? "At least 8 characters" : "Your password"}
                secureTextEntry
                autoCapitalize="none"
              />
              {error ? (
                <T size={14} style={{ color: "#ff6b7a" }}>
                  {error}
                </T>
              ) : null}
              <View style={{ flex: 1 }} />
              <Button
                label={busy ? "Please wait…" : step === "register" ? "Create account" : "Log in"}
                disabled={busy || !ready}
                onPress={submit}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
