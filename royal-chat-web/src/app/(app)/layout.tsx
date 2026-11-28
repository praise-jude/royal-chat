import AuthGate from "@/components/AuthGate";
import CallProvider from "@/components/CallProvider";
import Rail from "@/components/Rail";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AuthGate>
      <CallProvider>
        <div className="shell">
          <Rail />
          <main>{children}</main>
        </div>
      </CallProvider>
    </AuthGate>
  );
}
