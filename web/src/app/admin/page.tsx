import type { Metadata } from "next";
import { AdminView } from "@/components/rachatrip/admin/admin-view";

export const metadata: Metadata = { title: "Painel do sistema · RachaTrip", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminView />;
}
