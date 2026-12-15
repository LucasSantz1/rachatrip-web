import type { Metadata } from "next";
import { AuthView } from "@/components/rachatrip/auth/auth-view";

export const metadata: Metadata = { title: "Entrar ou criar conta · RachaTrip", robots: { index: false, follow: false } };

export default function AccountPage() {
  return <AuthView />;
}
