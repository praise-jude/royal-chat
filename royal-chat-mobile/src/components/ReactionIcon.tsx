import { LinearGradient } from "expo-linear-gradient";
import { Frown, HandHeart, Heart, Laugh, ThumbsUp, createLucideIcon } from "lucide-react-native";
import { T } from "@/components/ui";
import { fixed, useTheme } from "@/lib/theme";

const Wow = createLucideIcon("face-wow", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "face" }],
  ["path", { d: "M9 9h.01", key: "l" }],
  ["path", { d: "M15 9h.01", key: "r" }],
  ["circle", { cx: "12", cy: "15.5", r: "2.2", key: "mouth" }],
]);

// The server stores the emoji; the app draws it as an outline icon. [icon, name, colour on dark, colour on light]
const ICONS = {
  "👍": { Icon: ThumbsUp, label: "Like", dark: "#6f9bff", light: "#2f5fd0" },
  "❤️": { Icon: Heart, label: "Love", dark: "#ff5c8a", light: "#c92a5a" },
  "😂": { Icon: Laugh, label: "Haha", dark: "#ffc53d", light: "#996a00" },
  "😮": { Icon: Wow, label: "Wow", dark: "#ff9f43", light: "#b45a00" },
  "😢": { Icon: Frown, label: "Sad", dark: "#4fd8f5", light: "#0e7490" },
  "🙏": { Icon: HandHeart, label: "Thanks", dark: "#c59bff", light: "#7c3aed" },
};

export const reaction = (emoji: string) => ICONS[emoji as keyof typeof ICONS];

/** An outline icon in its own colour; white with a soft fill once it is your reaction (sits on the brand gradient). */
export default function ReactionIcon({ emoji, size = 18, active }: { emoji: string; size?: number; active?: boolean }) {
  const { mode } = useTheme();
  const r = reaction(emoji);
  if (!r) return <T size={size - 2}>{emoji}</T>;
  return <r.Icon size={size} strokeWidth={1.8} color={active ? fixed.onAccent : r[mode]} fill={active ? "rgba(255,255,255,0.22)" : "none"} />;
}

/** A reaction pill: outline when idle, branded gradient when it is yours. */
export function ReactionPill({ emoji, count, mine }: { emoji: string; count: number; mine: boolean }) {
  const { colors, mode } = useTheme();
  const tint = reaction(emoji)?.[mode] ?? colors.accentText;
  return (
    <LinearGradient
      colors={mine ? fixed.grad : [colors.bg, colors.bg]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 26, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1.5, borderColor: mine ? "rgba(255,255,255,0.35)" : `${tint}73` }}
    >
      <ReactionIcon emoji={emoji} size={15} active={mine} />
      {count > 1 ? (
        <T semi size={12} style={mine ? { color: fixed.onAccent } : undefined}>
          {count}
        </T>
      ) : null}
    </LinearGradient>
  );
}
