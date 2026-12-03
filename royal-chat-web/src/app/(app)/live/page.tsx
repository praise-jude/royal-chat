import type { Metadata } from "next";
import { Suspense } from "react";
import LiveView from "@/components/LiveView";

export const metadata: Metadata = { title: "Live · Royal Chat" };

export default function LivePage() {
  return (
    <Suspense fallback={null}>
      <LiveView />
    </Suspense>
  );
}
