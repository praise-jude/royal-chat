import type { Metadata } from "next";
import CommunitiesView from "@/components/CommunitiesView";

export const metadata: Metadata = { title: "Communities · Royal Chat" };

export default function Page() {
  return <CommunitiesView />;
}
