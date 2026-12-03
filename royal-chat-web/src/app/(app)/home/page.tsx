import type { Metadata } from "next";
import HomeView from "@/components/HomeView";

export const metadata: Metadata = { title: "Home · Royal Chat" };

export default function HomePage() {
  return <HomeView />;
}
