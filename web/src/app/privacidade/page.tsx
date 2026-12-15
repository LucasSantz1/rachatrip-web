import type { Metadata } from "next";
import { PrivacyPage } from "@/components/rachatrip/legal";

export const metadata: Metadata = { title: "Política de privacidade · RachaTrip" };

export default function Page() {
  return <PrivacyPage />;
}
