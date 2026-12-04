import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { ArrowLeft, Eye, EyeOff } from "lucide-react-native";
import { fixed, useTheme } from "@/lib/theme";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button, Grad, Screen, T, inputStyle } from "@/components/ui";

type Step = "welcome" | "register" | "login" | "phone" | "code" | "forgot" | "reset" | "emailcode";

function Field({ label, secureTextEntry, ...rest }: { label: string } & React.ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ gap: 4 }}>
      <T semi size={13}>
        {label}
      </T>
      <View style={{ justifyContent: "center" }}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          selectionColor={fixed.accent}
          style={[inputStyle(colors), secureTextEntry ? { paddingRight: 48 } : null]}
          secureTextEntry={secureTextEntry && hidden}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? "Show password" : "Hide password"} onPress={() => setHidden((h) => !h)} hitSlop={8} style={{ position: "absolute", right: 14 }}>
            {hidden ? <Eye size={20} color={colors.muted} /> : <EyeOff size={20} color={colors.muted} />}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function Welcome() {
  const router = useRouter();
  const { colors } = useTheme();
  const { signIn, signInWithPhone, signInWithEmailCode, resetPassword } = useSession();
  const [step, setStep] = useState<Step>("welcome");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [emailMode, setEmailMode] = useState<"signup" | "login">("signup");
  const [emailTo, setEmailTo] = useState("");
  const [ecode, setEcode] = useState("");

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

  async function sendReset() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/reset/start", { body: { identifier: identifier.trim() } });
      setStep("reset");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function finishReset() {
    setBusy(true);
    setError("");
    try {
      await resetPassword({ identifier: identifier.trim(), code: resetCode, password: newPassword });
      router.replace("/chats");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  // Email: we email a 6-digit code first (sign-up) or instead of a password (sign-in).
  async function emailLoginCode() {
    if (!username.includes("@")) return setError("Type your email address in the box above first.");
    setBusy(true);
    setError("");
    try {
      await api("/auth/email/login/start", { body: { email: username.trim() } });
      setEmailMode("login");
      setEmailTo(username.trim());
      setEcode("");
      setStep("emailcode");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function verifyEmail() {
    setBusy(true);
    setError("");
    try {
      await signInWithEmailCode(emailMode, { email: emailTo, code: ecode });
      router.replace("/chats");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function resendEmail() {
    setBusy(true);
    setError("");
    try {
      if (emailMode === "signup") await api("/auth/email/start", { body: { email: emailTo, displayName: displayName.trim(), password } });
      else await api("/auth/email/login/start", { body: { email: emailTo } });
      setError("A new code is on its way.");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (step === "register" && username.includes("@")) {
        await api("/auth/email/start", { body: { email: username.trim(), displayName: displayName.trim(), password } });
        setEmailMode("signup");
        setEmailTo(username.trim());
        setEcode("");
        setStep("emailcode");
        setBusy(false);
        return;
      }
      if (step === "register") {
        setError("Please sign up with your email address. We send you a code to confirm it, so each person has just one account.");
        setBusy(false);
        return;
      }
      await signIn("login", {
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
              <Image source={require("../../assets/icon.png")} accessibilityLabel="Royal Chat" style={{ width: 96, height: 96, borderRadius: 28 }} />
              <T heavy size={34}>
                Royal Chat
              </T>
              <T muted style={{ textAlign: "center", marginBottom: 12 }}>
                Messaging built for the world. Private, fast, and yours.
              </T>
              <Button label="Sign in or sign up with phone number" onPress={() => go("phone")} style={{ alignSelf: "stretch" }} />
              <Button label="Create an account with your email" kind="secondary" onPress={() => go("register")} style={{ alignSelf: "stretch" }} />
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
              <T muted>We&apos;ll text you a verification code. Include your country code, or start with 0 for a Nigerian number.</T>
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
          ) : step === "forgot" ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go("login")} hitSlop={8}>
                <ArrowLeft size={24} color={colors.text} />
              </Pressable>
              <T heavy size={26}>
                Reset your password
              </T>
              <T muted>Enter your email, username or phone number. We&apos;ll send a code to the email or phone saved on your account.</T>
              <Field label="Email, username or phone number" value={identifier} onChangeText={setIdentifier} placeholder="you@mail.com, username or +234 801 234 5678" autoCapitalize="none" autoCorrect={false} autoFocus />
              {error ? (
                <T size={14} style={{ color: "#ff6b7a" }}>
                  {error}
                </T>
              ) : null}
              <View style={{ flex: 1 }} />
              <Button label={busy ? "Sending…" : "Send code"} disabled={busy || !identifier.trim()} onPress={sendReset} />
            </>
          ) : step === "emailcode" ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go(emailMode === "signup" ? "register" : "login")} hitSlop={8}>
                <ArrowLeft size={24} color={colors.text} />
              </Pressable>
              <T heavy size={26}>
                Check your email
              </T>
              <T muted>We sent a 6-digit code to {emailTo}. It can take a minute, and may be in your spam folder.</T>
              <Field label="Verification code" value={ecode} onChangeText={(v) => setEcode(v.replace(/\D/g, "").slice(0, 6))} placeholder="······" keyboardType="number-pad" textContentType="oneTimeCode" maxLength={6} autoFocus />
              {error ? (
                <T size={14} style={{ color: error.startsWith("A new code") ? colors.text : "#ff6b7a" }}>
                  {error}
                </T>
              ) : null}
              <Button label={busy ? "Checking…" : emailMode === "signup" ? "Verify and create my account" : "Verify and sign in"} disabled={busy || ecode.length !== 6} onPress={verifyEmail} />
              <Button label="Send the code again" kind="secondary" disabled={busy} onPress={resendEmail} />
            </>
          ) : step === "reset" ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go("forgot")} hitSlop={8}>
                <ArrowLeft size={24} color={colors.text} />
              </Pressable>
              <T heavy size={26}>
                Choose a new password
              </T>
              <T muted>If that account exists, a 6-digit code is on its way: to its email, or by text to its phone. Check your spam folder too.</T>
              <Field label="Verification code" value={resetCode} onChangeText={(v) => setResetCode(v.replace(/\D/g, "").slice(0, 6))} placeholder="······" keyboardType="number-pad" textContentType="oneTimeCode" maxLength={6} autoFocus />
              <Field label="New password" value={newPassword} onChangeText={setNewPassword} placeholder="At least 8 characters" secureTextEntry autoCapitalize="none" />
              {error ? (
                <T size={14} style={{ color: "#ff6b7a" }}>
                  {error}
                </T>
              ) : null}
              <View style={{ flex: 1 }} />
              <Button label={busy ? "Saving…" : "Save and sign in"} disabled={busy || resetCode.length !== 6 || newPassword.length < 8} onPress={finishReset} />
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
                label={step === "register" ? "Email address" : "Username, email or phone number"}
                value={username}
                onChangeText={(v) => setUsername(v.toLowerCase())}
                placeholder={step === "register" ? "amara.chen or you@mail.com" : "amara.chen, email or 0803 000 0000"}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={254}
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
              {step === "login" ? <Button label="Email me a sign-in code" kind="secondary" disabled={busy} onPress={emailLoginCode} /> : null}
              {step === "login" ? <Button label="Sign in with a text-message code" kind="secondary" onPress={() => go("phone")} /> : null}
              {step === "login" ? <Button label="Forgot password?" kind="secondary" onPress={() => go("forgot")} /> : null}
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
