import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { RachaTripProvider } from "@/components/rachatrip/provider";
import { AppShell } from "@/components/rachatrip/app-shell";
import "./globals.css";

// Em aparelhos Apple a pilha de fontes usa a SF Pro do sistema. Nos demais
// (Windows, Android, Linux) entra a Inter, com eixo de tamanho óptico,
// que é a alternativa aberta mais próxima da SF.
const inter = localFont({
  src: [
    { path: "./fonts/inter-latin-opsz-normal.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/inter-latin-ext-opsz-normal.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RachaTrip",
  description: "Organize as despesas da viagem, divida os gastos e acerte as contas.",
  appleWebApp: { capable: true, title: "RachaTrip", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>
        <a
          href="#conteudo"
          className="glass fixed top-3 left-3 z-[100] -translate-y-24 rounded-full px-4 py-2 text-subhead font-semibold focus:translate-y-0"
        >
          Ir para o conteúdo
        </a>
        <RachaTripProvider>
          <AppShell>{children}</AppShell>
        </RachaTripProvider>
        <Toaster />
        <noscript>Ative o JavaScript para usar o RachaTrip.</noscript>
      </body>
    </html>
  );
}
