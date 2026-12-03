import { BadgeCheck } from "lucide-react";

/** Blue tick for verified (VIP) accounts. */
export default function VerifiedBadge({ size = 15 }: { size?: number }) {
  return <BadgeCheck size={size} aria-label="Verified account" role="img" style={{ color: "#3b9cff", marginLeft: 4, verticalAlign: "-2px", flex: "none" }} />;
}
