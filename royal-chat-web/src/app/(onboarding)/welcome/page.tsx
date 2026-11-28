import type { Metadata } from "next";
import Onboarding from "@/components/Onboarding";

export const metadata: Metadata = { title: "Welcome · Royal Chat" };

export default function WelcomePage() {
  return <Onboarding />;
}
