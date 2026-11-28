import type { Metadata } from "next";
import UpdatesView from "@/components/UpdatesView";

export const metadata: Metadata = { title: "Updates · Royal Chat" };

export default function Page() {
  return <UpdatesView />;
}
