import type { Metadata } from "next";
import { ClosingView } from "@/components/rachatrip/views/closing";

export const metadata: Metadata = { title: "Fechamento · RachaTrip" };

export default function ClosingPage() {
  return <ClosingView />;
}
