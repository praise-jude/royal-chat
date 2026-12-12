import { Frown, HandHeart, Heart, Laugh, ThumbsUp, createLucideIcon } from "lucide-react";

const Wow = createLucideIcon("face-wow", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "face" }],
  ["path", { d: "M9 9h.01", key: "l" }],
  ["path", { d: "M15 9h.01", key: "r" }],
  ["circle", { cx: "12", cy: "15.5", r: "2.2", key: "mouth" }],
]);

// The server stores the emoji; the app draws it as an outline icon.
const ICONS = {
  "👍": { Icon: ThumbsUp, name: "like", label: "Like" },
  "❤️": { Icon: Heart, name: "love", label: "Love" },
  "😂": { Icon: Laugh, name: "haha", label: "Haha" },
  "😮": { Icon: Wow, name: "wow", label: "Wow" },
  "😢": { Icon: Frown, name: "sad", label: "Sad" },
  "🙏": { Icon: HandHeart, name: "thanks", label: "Thanks" },
};

export const reaction = (emoji: string) => ICONS[emoji as keyof typeof ICONS];

export default function ReactionIcon({ emoji, size = 18 }: { emoji: string; size?: number }) {
  const r = reaction(emoji);
  return r ? <r.Icon size={size} strokeWidth={1.8} aria-hidden /> : <span aria-hidden>{emoji}</span>;
}
