import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "RachaTrip",
    short_name: "RachaTrip",
    description: "Divida as despesas da viagem e acerte as contas com o grupo, mesmo sem internet.",
    lang: "pt-BR",
    start_url: "/app/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f2f7",
    theme_color: "#197450",
    categories: ["finance", "travel"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nova despesa", url: "/app/despesas/?nova=1", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Acerto de contas", url: "/app/acertos/", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
