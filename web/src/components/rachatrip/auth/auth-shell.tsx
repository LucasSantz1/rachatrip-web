import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BrandMark } from "../brand";

/**
 * Fundo noturno das telas de conta, como na eficiência energética, nas cores
 * do RachaTrip: verde-escuro da marca com um brilho laranja do pôr do sol.
 */
export function AuthShell({ children, back = { href: "/", label: "Voltar para o app" } }: { children: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#0b1f17] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_85%_10%,rgb(47_179_111/0.28),transparent_60%),radial-gradient(40rem_30rem_at_10%_100%,rgb(255_159_10/0.16),transparent_60%)]"
      />
      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-10 sm:px-8">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 rounded-xl">
            <BrandMark className="size-9" />
            <span className="text-title3 font-bold tracking-[-0.03em]">
              Racha<span className="text-[#4bd78b]">Trip</span>
            </span>
          </Link>
          <Link
            href={back.href}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-white/85 hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
            <span className="sm:hidden">Voltar</span>
            <span className="hidden sm:inline">{back.label}</span>
          </Link>
        </header>
        <div className="mt-6 flex flex-1 flex-col lg:mt-8">{children}</div>
      </div>
    </div>
  );
}

/** Cartão claro (ou escuro, no modo escuro) que segura o formulário. */
export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main
      className={cn(
        "rounded-[1.75rem] bg-elevated p-5 text-label shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] sm:p-8",
        className,
      )}
    >
      {children}
    </main>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl px-4 py-3 text-subhead text-pretty",
        tone === "error" && "bg-debit-soft text-debit",
        tone === "success" && "bg-credit-soft text-label",
        tone === "info" && "bg-fill-4 text-label-2",
      )}
    >
      {children}
    </p>
  );
}
