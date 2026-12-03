import { BadgeCheck } from "lucide-react-native";

/** Blue tick for verified (VIP) accounts. */
export default function VerifiedBadge({ size = 16 }: { size?: number }) {
  return <BadgeCheck size={size} color="#3b9cff" accessibilityLabel="Verified account" />;
}
