"use client";

import { Download, History, Luggage, Plus, UserPlus } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SyncBadge } from "./account-card";
import { BrandMark } from "./brand";
import { Editors } from "./editors";
import { useScrolled } from "./hooks";
import { useRachaTrip, useRachaTripReady } from "./provider";
import { sectionFor, type SectionKey } from "./sections";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { TripCover } from "./trip-cover";

export function AppShell({ children }: { children: ReactNode }) {
  const ready = useRachaTripReady();
  if (!ready) return <LaunchScreen />;
  return <ReadyShell>{children}</ReadyShell>;
}

/** Tela inicial exibida no HTML estático até o localStorage ser lido. */
function LaunchScreen() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Carregando o RachaTrip">
      <div className="flex animate-pop items-center gap-3 opacity-90">
        <BrandMark className="size-12" />
        <span className="text-title2 font-bold">RachaTrip</span>
      </div>
    </div>
  );
}

function ReadyShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const section = sectionFor(pathname);
  const { trip } = useRachaTrip();

  // Telas que aparecem sozinhas, sem menu: link pessoal, conta, termos e painel.
  if (/^\/(entrar|conta|termos|privacidade|admin)(\/|$)/.test(pathname ?? "")) return <>{children}</>;

  return (
    <>
      <Ambient />
      <Sidebar current={section.key} />
      <div className="relative min-h-dvh lg:pl-[18.5rem] print:pl-0">
        <DesktopToolbar section={section.key} title={section.key === "overview" ? trip.name : section.label} />
        <MobileHeader title={section.key === "overview" ? trip.name : section.label} />
        <main
          id="conteudo"
          tabIndex={-1}
          className="mx-auto w-full max-w-[90rem] px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] outline-none sm:px-6 lg:px-8 lg:pb-16"
        >
          <div key={`${section.key}-${trip.id}`} className="animate-rise">
            {children}
          </div>
        </main>
      </div>
      <TabBar current={section.key} />
      <Editors />
    </>
  );
}

/** Lavagem de cor com a capa da viagem, atrás do vidro (como no Apple Music). */
function Ambient() {
  const { trip } = useRachaTrip();
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[75vh] overflow-hidden opacity-55 print:hidden [mask-image:linear-gradient(to_bottom,black_10%,transparent)] dark:opacity-40"
    >
      <div className="absolute -inset-[15%] scale-110 blur-[90px] saturate-150">
        <TripCover trip={trip} detail={false} eager className="size-full" sizes="40vw" />
      </div>
    </div>
  );
}

function usePrimaryAction(section: SectionKey) {
  const { openEditor, exportSummary, settlement, isAdmin } = useRachaTrip();
  if (section === "people" && isAdmin) return { label: "Adicionar participante", icon: Plus, run: () => openEditor({ kind: "person" }) };
  if (section === "settlement") {
    return { label: "Exportar resumo", icon: Download, run: exportSummary, disabled: settlement.status !== "ready" };
  }
  return { label: "Nova despesa", icon: Plus, run: () => openEditor({ kind: "expense" }) };
}

function DesktopToolbar({ section, title }: { section: SectionKey; title: string }) {
  const scrolled = useScrolled(section === "overview" ? 260 : 80);
  const { exportSummary, settlement, openEditor, trip, isAdmin } = useRachaTrip();
  const primary = usePrimaryAction(section);
  const PrimaryIcon = primary.icon;
  return (
    <div className="sticky top-0 z-30 hidden h-[4.75rem] items-center gap-3 px-8 lg:flex print:hidden">
      <div className={cn("scroll-edge-top absolute inset-x-0 -bottom-6 top-0 -z-10 transition-opacity duration-300", scrolled ? "opacity-100" : "opacity-0")} />
      <p
        className={cn(
          "min-w-0 truncate text-headline font-semibold transition-[opacity,transform] duration-500 [transition-timing-function:var(--spring-soft)]",
          scrolled ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0",
        )}
        aria-hidden={!scrolled}
      >
        {title}
      </p>
      <div className="ml-auto flex items-center gap-2">
        <SyncBadge onOpenAccount={() => openEditor({ kind: "account" })} />
        {trip.sync && (
          <Button variant="glass" size="icon" aria-label="Histórico da viagem" title="Histórico" onClick={() => openEditor({ kind: "history" })}>
            <History />
          </Button>
        )}
        {!trip.demo && (isAdmin || trip.sync) && (
          <Button variant="glass" onClick={() => openEditor({ kind: "share" })}>
            <UserPlus />
            Compartilhar
          </Button>
        )}
        {section !== "settlement" && section !== "people" && (
          <Button variant="glass" onClick={exportSummary} disabled={settlement.status !== "ready"} aria-label="Exportar resumo em CSV">
            <Download />
            Exportar
          </Button>
        )}
        <Button onClick={primary.run} disabled={primary.disabled}>
          <PrimaryIcon strokeWidth={2.5} />
          {primary.label}
        </Button>
      </div>
    </div>
  );
}

function MobileHeader({ title }: { title: string }) {
  const scrolled = useScrolled(60);
  const { openEditor, exportSummary, settlement, trip, isAdmin } = useRachaTrip();
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 lg:hidden print:hidden">
      <div className={cn("scroll-edge-top absolute inset-x-0 -bottom-5 top-0 -z-10 transition-opacity duration-300", scrolled ? "opacity-100" : "opacity-0")} />
      <Button variant="glass" size="icon" aria-label="Abrir viagens" onClick={() => openEditor({ kind: "trips" })}>
        <Luggage className="size-5" />
      </Button>
      <p
        className={cn(
          "min-w-0 flex-1 truncate text-center text-headline font-semibold transition-[opacity,transform] duration-500",
          scrolled ? "opacity-100" : "translate-y-1 opacity-0",
        )}
        aria-hidden={!scrolled}
      >
        {title}
      </p>
      <SyncBadge onOpenAccount={() => openEditor({ kind: "account" })} className="h-11" />
      {!trip.demo && (isAdmin || trip.sync) ? (
        <Button variant="glass" size="icon" aria-label="Compartilhar viagem" onClick={() => openEditor({ kind: "share" })}>
          <UserPlus className="size-5" />
        </Button>
      ) : (
        <Button
          variant="glass"
          size="icon"
          aria-label="Exportar resumo em CSV"
          onClick={exportSummary}
          disabled={settlement.status !== "ready"}
        >
          <Download className="size-5" />
        </Button>
      )}
    </header>
  );
}

