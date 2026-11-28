import AuthGate from "@/components/AuthGate";
import Rail from "@/components/Rail";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AuthGate>
      <div className="shell">
        <Rail />
        <main>{children}</main>
      </div>
    </AuthGate>
  );
}
