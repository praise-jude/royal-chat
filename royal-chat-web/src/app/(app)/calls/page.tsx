import type { Metadata } from "next";
import CallsView from "@/components/CallsView";

export const metadata: Metadata = { title: "Calls · Royal Chat" };

export default function Page() {
  return <CallsView />;
}
