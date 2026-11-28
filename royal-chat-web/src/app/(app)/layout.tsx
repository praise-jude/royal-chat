import Rail from "@/components/Rail";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="shell">
      <Rail />
      <main>{children}</main>
    </div>
  );
}
