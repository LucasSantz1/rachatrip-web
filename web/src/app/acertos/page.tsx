import type { Metadata } from "next";
import { SettlementView } from "@/components/rachatrip/views/settlement";

export const metadata: Metadata = { title: "Acerto de contas · RachaTrip" };

export default function SettlementPage() {
  return <SettlementView />;
}
