import type { Metadata } from "next";
import AiAssistant from "@/components/AiAssistant";

export const metadata: Metadata = { title: "Royal AI · Royal Chat" };

export default function Page() {
  return <AiAssistant />;
}
