import type { Metadata } from "next";
import AdminView from "@/components/AdminView";

export const metadata: Metadata = { title: "Admin · Royal Chat" };

export default function AdminPage() {
  return <AdminView />;
}
