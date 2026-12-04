import type { Metadata } from "next";
import MusicRadio from "@/components/MusicRadio";

export const metadata: Metadata = { title: "Royal Radio · Royal Chat" };

export default function MusicPage() {
  return <MusicRadio />;
}
