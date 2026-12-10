import type { Metadata } from "next";
import { JoinView } from "@/components/rachatrip/views/join";

export const metadata: Metadata = { title: "Entrar na viagem · RachaTrip", robots: { index: false } };

export default function JoinPage() {
  return <JoinView />;
}
