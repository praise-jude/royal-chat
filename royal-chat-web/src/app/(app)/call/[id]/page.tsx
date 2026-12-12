import type { Metadata } from "next";
import { Suspense } from "react";
import JoinCall from "@/components/JoinCall";

export const metadata: Metadata = { title: "Join call · Royal Chat" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      {params.then(({ id }) => (
        <JoinCall id={id} />
      ))}
    </Suspense>
  );
}
