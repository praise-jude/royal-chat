import type { Metadata } from "next";
import DownloadApp from "@/components/DownloadApp";

export const metadata: Metadata = { title: "Get the Android app · Royal Chat", description: "Download Royal Chat for Android." };

// Public page (no sign-in needed) so anyone you share the link with can install the app.
export default function DownloadPage() {
  return <DownloadApp />;
}
