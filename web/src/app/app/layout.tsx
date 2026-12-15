import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/rachatrip/app-shell";
import { RequireAccount } from "@/components/rachatrip/require-account";

export const metadata: Metadata = {
  title: "RachaTrip",
  robots: { index: false },
};

/** O app só abre com uma conta (e-mail e senha ou Google). */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAccount>
      <AppShell>{children}</AppShell>
    </RequireAccount>
  );
}
