"use client";

import { LayoutDashboard, LoaderCircle, LockKeyhole, LogOut, Map as MapIcon, ScrollText, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { whoAmI, type WhoAmI } from "@/lib/admin";
import { signOut, useCloud } from "@/lib/cloud";
import { cn } from "@/lib/utils";
import { AuthCard, AuthShell, Notice } from "../auth/auth-shell";
import { BrandMark } from "../brand";
import { LoginPrompt } from "../editors/account";
import { AuditSection, OverviewSection, TripsSection, UsersSection } from "./admin-sections";
import { MfaGate } from "./mfa-gate";

type Tab = "overview" | "users" | "trips" | "audit";

const TABS: { key: Tab; label: string; icon: typeof Users }[] = [
  { key: "overview", label: "Visão geral", icon: LayoutDashboard },
  { key: "users", label: "Contas", icon: Users },
  { key: "trips", label: "Viagens", icon: MapIcon },
  { key: "audit", label: "Registro", icon: ScrollText },
];

/**
 * Painel do dono do sistema. Só abre para quem está em private.platform_admins
 * e confirmou o segundo fator nesta sessão (aal2); o banco confere de novo em
 * cada consulta, então esconder a tela não é a proteção: é só a porta.
 */
export function AdminView() {
  const cloud = useCloud();
  const [who, setWho] = useState<WhoAmI | null>();
  const [error, setError] = useState<string>();
  const userId = cloud.user?.id;
  const permanent = Boolean(cloud.user && !cloud.user.isAnonymous);

  const check = useCallback(() => {
    whoAmI()
      .then((value) => {
        setWho(value);
        setError(undefined);
      })
      .catch((failure: Error) => {
        setWho(null);
        setError(failure.message);
      });
  }, []);

  useEffect(() => {
    if (!permanent) return;
    // Consulta externa (banco): o estado muda só quando a resposta chega.
    whoAmI()
      .then((value) => {
        setWho(value);
        setError(undefined);
      })
      .catch((failure: Error) => {
        setWho(null);
        setError(failure.message);
      });
  }, [permanent, userId]);

  if (!cloud.enabled || !cloud.authReady || (permanent && who === undefined && !error)) {
    return (
      <AuthShell>
        <div className="grid flex-1 place-items-center">
          <LoaderCircle className="size-7 animate-spin text-white/70" />
        </div>
      </AuthShell>
    );
  }

  if (!permanent || !who?.is_admin) {
    return (
      <AuthShell>
        <div className="grid flex-1 place-items-center">
          <AuthCard className="w-full max-w-[30rem] animate-rise">
            <div className="grid gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-fill-3 text-label-2">
                <LockKeyhole className="size-7" />
              </span>
              <h1 className="text-[2rem] leading-tight font-bold tracking-[-0.025em]">Painel do sistema</h1>
              {!permanent ? (
                <LoginPrompt intro="Área restrita. Entre com a conta do dono do RachaTrip." next="/admin/" />
              ) : (
                <>
                  <Notice tone={error ? "error" : "info"}>{error ?? "Esta conta não tem acesso ao painel."}</Notice>
                  <Button asChild variant="secondary">
                    <Link href="/app/">Voltar para o app</Link>
                  </Button>
                </>
              )}
            </div>
          </AuthCard>
        </div>
      </AuthShell>
    );
  }

  if (who.aal !== "aal2") {
    return (
      <AuthShell>
        <div className="grid flex-1 place-items-center">
          <AuthCard className="w-full max-w-[30rem] animate-rise">
            <MfaGate onVerified={check} />
          </AuthCard>
        </div>
      </AuthShell>
    );
  }

  return <Dashboard email={cloud.user?.email ?? ""} />;
}

function Dashboard({ email }: { email: string }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [openTrip, setOpenTrip] = useState<string>();

  return (
    <div className="min-h-dvh bg-grouped">
      <header className="glass sticky top-0 z-30 border-b border-separator">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="grid leading-tight">
              <strong className="text-headline font-bold">Painel do sistema</strong>
              <span className="text-caption1 text-label-2">{email}</span>
            </span>
          </Link>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => signOut()}>
            <LogOut />
            Sair
          </Button>
        </div>
        <nav aria-label="Seções do painel" className="mx-auto max-w-6xl px-4 pb-3 sm:px-6">
          <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-fill-3 p-1 sm:max-w-xl">
            {TABS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key);
                  if (key !== "trips") setOpenTrip(undefined);
                }}
                className={cn(
                  "flex h-9 items-center justify-center gap-1.5 rounded-lg text-footnote font-semibold transition-[background-color,box-shadow]",
                  tab === key ? "bg-elevated shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)]" : "text-label-2",
                )}
              >
                <Icon className="hidden size-4 sm:block" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {tab === "overview" && <OverviewSection />}
        {tab === "users" && (
          <UsersSection
            onOpenTrip={(tripId) => {
              setOpenTrip(tripId);
              setTab("trips");
            }}
          />
        )}
        {tab === "trips" && <TripsSection openTripId={openTrip} onOpenTrip={setOpenTrip} />}
        {tab === "audit" && <AuditSection />}
      </main>
    </div>
  );
}
