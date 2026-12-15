import type { Metadata } from "next";
import { TermsPage } from "@/components/rachatrip/legal";

export const metadata: Metadata = { title: "Termos de uso · RachaTrip" };

export default function Page() {
  return <TermsPage />;
}
