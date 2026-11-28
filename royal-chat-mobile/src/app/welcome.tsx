import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { ArrowLeft, Camera } from "lucide-react-native";
import { fixed, font, useTheme } from "@/lib/theme";
import { Button, Grad, Screen, T, inputStyle } from "@/components/ui";

type Step = "welcome" | "phone" | "otp" | "profile";

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  ...rest
}: {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
} & Partial<React.ComponentProps<typeof TextInput>>) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      {label ? (
        <T semi size={13}>
          {label}
        </T>
      ) : null}
      <TextInput
        accessibilityLabel={label ?? placeholder}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        selectionColor={fixed.accent}
        style={inputStyle(colors)}
        {...rest}
      />
    </View>
  );
}

// UI only: no SMS is sent and no account is created. Any 6 digits "verify".
export default function Welcome() {
  const router = useRouter();
  const { colors } = useTheme();
  const [step, setStep] = useState<Step>("welcome");
  const [code, setCode] = useState("+234");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");

  const back = (to: Step) => (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setStep(to)} hitSlop={8}>
      <ArrowLeft size={24} color={colors.text} />
    </Pressable>
  );

  return (
    <Screen edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          {step === "welcome" && (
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
              <Button label="Create an account" onPress={() => setStep("phone")} style={{ alignSelf: "stretch" }} />
              <Button
                label="I already have an account"
                kind="secondary"
                onPress={() => router.replace("/chats")}
                style={{ alignSelf: "stretch" }}
              />
            </View>
          )}

          {step === "phone" && (
            <>
              {back("welcome")}
              <T heavy size={26}>
                Enter your number
              </T>
              <T muted>We&apos;ll send a verification code by SMS.</T>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ width: 84 }}>
                  <Field label="Code" value={code} onChangeText={setCode} keyboardType="phone-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Phone number"
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="801 234 5678"
                    keyboardType="phone-pad"
                    autoFocus
                  />
                </View>
              </View>
              <View style={{ flex: 1 }} />
              <Button
                label="Send code"
                disabled={phone.replace(/\D/g, "").length < 6}
                onPress={() => setStep("otp")}
              />
            </>
          )}

          {step === "otp" && (
            <>
              {back("phone")}
              <T heavy size={26}>
                Verify your number
              </T>
              <T muted>
                Enter the 6-digit code sent to {code} {phone}.
              </T>
              <Field
                value={otp}
                onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))}
                placeholder="······"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                maxLength={6}
                autoFocus
                style={{ textAlign: "center", letterSpacing: 10, fontSize: 24, fontFamily: font.heavy }}
              />
              <T muted size={13}>
                Resend code (0:42)
              </T>
              <View style={{ flex: 1 }} />
              <Button label="Verify" disabled={otp.length !== 6} onPress={() => setStep("profile")} />
            </>
          )}

          {step === "profile" && (
            <>
              {back("otp")}
              <T heavy size={26}>
                Set up your profile
              </T>
              <View
                style={{
                  alignSelf: "center",
                  width: 96,
                  height: 96,
                  borderRadius: 48,
                  borderWidth: 2,
                  borderStyle: "dashed",
                  borderColor: "#6f86ff",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Camera size={28} color={colors.muted} />
              </View>
              <Field label="Display name" value={name} onChangeText={setName} placeholder="Amara Chen" />
              <Field
                label="Username"
                value={username}
                onChangeText={setUsername}
                placeholder="@amara.chen"
                autoCapitalize="none"
              />
              <Field
                label="Email (optional)"
                value={email}
                onChangeText={setEmail}
                placeholder="name@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <View style={{ flex: 1 }} />
              <Button label="Continue" disabled={!name.trim()} onPress={() => router.replace("/chats")} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
