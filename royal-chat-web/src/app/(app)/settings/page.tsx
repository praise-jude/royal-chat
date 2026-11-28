import type { Metadata } from "next";
import PrivacySettings from "@/components/PrivacySettings";

export const metadata: Metadata = { title: "Settings · Royal Chat" };

export default function SettingsPage() {
  return <PrivacySettings />;
}
