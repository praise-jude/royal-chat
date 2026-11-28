import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { fixed, useTheme } from "@/lib/theme";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button, Grad, Screen, T, inputStyle } from "@/components/ui";

type Step = "welcome" | "register" | "login" | "phone" | "code";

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
  const { signIn, signInWithPhone } = useSession();
  const [step, setStep] = useState<Step>("welcome");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [needsName, setNeedsName] = useState(false);

  const go = (s: Step) => {
    setStep(s);
    setError("");
  };

  async function sendCode() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/phone/start", { body: { phone } });
      setStep("code");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function verifyCode() {
    setBusy(true);
    setError("");
    try {
      await signInWithPhone({ phone, code, displayName: needsName ? displayName.trim() : undefined });
      router.replace("/chats");
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setNeedsName(true);
      setError((e as Error).message);
      setBusy(false);
    }
  }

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
              <Button label="Sign up with phone number" onPress={() => go("phone")} style={{ alignSelf: "stretch" }} />
              <Button label="Create an account with a username" kind="secondary" onPress={() => go("register")} style={{ alignSelf: "stretch" }} />
              <Button label="I already have an account" kind="secondary" onPress={() => go("login")} style={{ alignSelf: "stretch" }} />
            </View>
          ) : step === "phone" ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go("welcome")} hitSlop={8}>
                <ArrowLeft size={24} color={colors.text} />
              </Pressable>
              <T heavy size={26}>
                Enter your number
              </T>
              <T muted>We&apos;ll text you a verification code. Include your country code.</T>
              <Field label="Phone number" value={phone} onChangeText={setPhone} placeholder="+234 801 234 5678" keyboardType="phone-pad" textContentType="telephoneNumber" autoFocus />
              {error ? (
                <T size={14} style={{ color: "#ff6b7a" }}>
                  {error}
                </T>
              ) : null}
              <View style={{ flex: 1 }} />
              <Button label={busy ? "Sending…" : "Send code"} disabled={busy || phone.replace(/\D/g, "").length < 8} onPress={sendCode} />
            </>
          ) : step === "code" ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => { setCode(""); go("phone"); }} hitSlop={8}>
                <ArrowLeft size={24} color={colors.text} />
              </Pressable>
              <T heavy size={26}>
                Verify your number
              </T>
              <T muted>Enter the 6-digit code we sent to {phone}.</T>
              <Field
                label="Verification code"
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                placeholder="······"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                maxLength={6}
                autoFocus
              />
              {needsName ? <Field label="Your name" value={displayName} onChangeText={setDisplayName} placeholder="Amara Chen" maxLength={60} /> : null}
              {error ? (
                <T size={14} style={{ color: "#ff6b7a" }}>
                  {error}
                </T>
              ) : null}
              <Button label="Resend code" kind="secondary" disabled={busy} onPress={sendCode} />
              <View style={{ flex: 1 }} />
              <Button label={busy ? "Checking…" : "Verify"} disabled={busy || code.length !== 6 || (needsName && !displayName.trim())} onPress={verifyCode} />
            </>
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
