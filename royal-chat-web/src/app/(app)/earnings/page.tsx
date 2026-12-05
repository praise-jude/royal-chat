import type { Metadata } from "next";
import EarningsView from "@/components/EarningsView";

export const metadata: Metadata = { title: "Creator earnings · Royal Chat" };

export default function Page() {
  return <EarningsView />;
}
