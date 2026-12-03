import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Image, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fixed, font, useTheme } from "@/lib/theme";

export function Screen({ children, edges }: { children: ReactNode; edges?: ("top" | "bottom" | "left" | "right")[] }) {
  const { colors } = useTheme();
  return (
    <LinearGradient colors={[colors.bg, colors.bgEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <SafeAreaView edges={edges ?? ["top"]} style={{ flex: 1 }}>
        {children}
      </SafeAreaView>
    </LinearGradient>
  );
}

export function Grad({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient colors={fixed.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>
      {children}
    </LinearGradient>
  );
}

export function T({
  children,
  style,
  muted,
  accent,
  heavy,
  semi,
  size = 15,
  numberOfLines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  muted?: boolean;
  accent?: boolean;
  heavy?: boolean;
  semi?: boolean;
  size?: number;
  numberOfLines?: number;
}) {
  const { colors } = useTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily: heavy ? font.heavy : semi ? font.semi : font.regular,
          fontSize: size,
          color: accent ? colors.accentText : muted ? colors.muted : colors.text,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Avatar({
  initials,
  tone,
  size,
  ring,
  online,
  photo,
  children,
}: {
  initials?: string;
  tone?: "neutral" | "alt";
  size: number;
  ring?: "new" | "seen";
  online?: boolean;
  /** Profile photo: shown instead of initials when set. */
  photo?: { uri: string; token: string | null } | null;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const t = fixed.tones[tone ?? "default"];
  const circle = (
    <View>
      <LinearGradient
        colors={t.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
      >
        {photo ? (
          <Image source={{ uri: photo.uri, headers: photo.token ? { authorization: `Bearer ${photo.token}` } : undefined }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        ) : (
          (children ?? (
            <T heavy size={Math.round(size * 0.34)} style={{ color: t.fg }}>
              {initials}
            </T>
          ))
        )}
      </LinearGradient>
      {online ? (
        <View
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            width: 13,
            height: 13,
            borderRadius: 7,
            backgroundColor: fixed.online,
            borderWidth: 2,
            borderColor: colors.bg,
          }}
        />
      ) : null}
    </View>
  );
  if (!ring) return circle;
  return (
    <View
      style={{
        padding: 3,
        borderRadius: (size + 14) / 2,
        borderWidth: 2,
        borderColor: ring === "new" ? "#6f86ff" : colors.divider,
      }}
    >
      {circle}
    </View>
  );
}

export function Button({
  label,
  onPress,
  kind = "primary",
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  kind?: "primary" | "secondary";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const primary = kind === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed ? 0.85 : 1, borderRadius: 16, overflow: "hidden" }, style]}
    >
      {primary ? (
        <Grad style={{ paddingVertical: 15, paddingHorizontal: 18, alignItems: "center" }}>
          <T heavy size={15} style={{ color: fixed.onAccent }}>
            {label}
          </T>
        </Grad>
      ) : (
        <View
          style={{
            paddingVertical: 14,
            paddingHorizontal: 18,
            alignItems: "center",
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.divider,
            borderRadius: 16,
          }}
        >
          <T heavy size={15}>
            {label}
          </T>
        </View>
      )}
    </Pressable>
  );
}

export function Header({ title, right, left }: { title?: string; right?: ReactNode; left?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.divider,
      }}
    >
      {left}
      {title ? (
        <T heavy size={28} style={{ flex: 1, letterSpacing: -0.5 }}>
          {title}
        </T>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {right}
    </View>
  );
}

export function IconButton({
  children,
  onPress,
  label,
  disabled,
}: {
  children: ReactNode;
  onPress?: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.45 : 1 }}
    >
      {children}
    </Pressable>
  );
}

export function Row({
  onPress,
  onLongPress,
  children,
  disabled,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || (!onPress && !onLongPress)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginHorizontal: 8,
        marginBottom: 2,
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderRadius: 18,
        backgroundColor: pressed ? colors.surfaceStrong : "transparent",
      })}
    >
      {children}
    </Pressable>
  );
}

/** Rounded translucent text field style shared by every input. */
export function inputStyle(colors: ReturnType<typeof useTheme>["colors"]): TextStyle {
  return {
    fontFamily: font.regular,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  };
}
