import type { Metadata, Viewport } from "next";
import { Landing } from "@/components/landing/landing";

export const metadata: Metadata = {
  title: "RachaTrip — divida a viagem, não a amizade",
  description:
    "Lance os gastos da viagem de qualquer celular, veja quem deve para quem e acerte tudo no Pix. Grátis, funciona até sem internet.",
  openGraph: {
    title: "RachaTrip — a viagem é de todos. A conta também.",
    description: "Lance os gastos, veja quem deve para quem e acerte tudo no Pix.",
    type: "website",
    locale: "pt_BR",
  },
};

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function LandingPage() {
  return <Landing />;
}
