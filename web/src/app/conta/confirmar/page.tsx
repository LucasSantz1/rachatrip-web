import type { Metadata } from "next";
import { ConfirmView } from "@/components/rachatrip/auth/confirm-view";

export const metadata: Metadata = { title: "Confirmar conta · RachaTrip", robots: { index: false, follow: false } };

export default function ConfirmPage() {
  return <ConfirmView />;
}
