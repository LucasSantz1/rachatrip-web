"use client";

import { ChevronRight, Cloud, CloudAlert, CloudCheck, CloudOff, LoaderCircle, UserRound } from "lucide-react";
import { syncNow, useCloud, type CloudStatus } from "@/lib/cloud";
import { cn } from "@/lib/utils";

export function syncLabel(cloud: CloudStatus) {
  if (cloud.phase === "offline") return cloud.pending ? `Sem internet · ${cloud.pending} para enviar` : "Sem internet · salvo no aparelho";
  if (cloud.phase === "syncing") return "Sincronizando…";
  if (cloud.phase === "error") return "Erro ao sincronizar";
  if (cloud.rejected.length) return `${cloud.rejected.length} alteração${cloud.rejected.length > 1 ? "ões" : ""} recusada${cloud.rejected.length > 1 ? "s" : ""}`;
  if (cloud.pending) return `${cloud.pending} alteração${cloud.pending > 1 ? "ões" : ""} para enviar`;
  return "Tudo sincronizado";
}

export function SyncIcon({ cloud, className }: { cloud: CloudStatus; className?: string }) {
  if (cloud.phase === "syncing") return <LoaderCircle className={cn("animate-spin", className)} aria-hidden="true" />;
  if (cloud.phase === "offline") return <CloudOff className={className} aria-hidden="true" />;
  if (cloud.phase === "error" || cloud.rejected.length) return <CloudAlert className={cn("text-debit", className)} aria-hidden="true" />;
  if (cloud.pending) return <Cloud className={className} aria-hidden="true" />;
  return <CloudCheck className={className} aria-hidden="true" />;
}

/** Cartão da conta: quem está conectado e o estado da sincronização. */
export function AccountCard({ onOpen, className }: { onOpen: () => void; className?: string }) {
  const cloud = useCloud();
  if (!cloud.enabled) return null;
  const user = cloud.user;
  const title = !user ? "Entrar para compartilhar" : user.isAnonymous ? "Acesso pelo link" : (user.email ?? "Conta");
  const subtitle = !user ? "Use seu e-mail para criar links da viagem" : syncLabel(cloud);

  return (
    <button type="button" onClick={onOpen} className={cn("pressable surface flex w-full items-center gap-3 rounded-2xl p-3 text-left", className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint-soft text-tint-text">
        {user ? <SyncIcon cloud={cloud} className="size-5" /> : <UserRound className="size-5" aria-hidden="true" />}
      </span>
      <span className="grid min-w-0 flex-1">
        <strong className="truncate text-subhead font-semibold">{title}</strong>
        <span className="truncate text-footnote text-label-2">{subtitle}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-label-3" aria-hidden="true" />
    </button>
  );
}

/**
 * Selo de sincronização da barra superior. Toque: sincroniza agora (útil
 * quando a internet volta); se houver erro, abre a conta.
 */
export function SyncBadge({ onOpenAccount, className }: { onOpenAccount: () => void; className?: string }) {
  const cloud = useCloud();
  if (!cloud.enabled || !cloud.user) return null;
  const problem = cloud.phase === "error" || cloud.rejected.length > 0;
  const label = syncLabel(cloud);
  return (
    <button
      type="button"
      onClick={() => (problem ? onOpenAccount() : void syncNow({ full: true }))}
      aria-label={`${label}. Toque para sincronizar agora.`}
      title={label}
      className={cn(
        "pressable flex h-9 items-center gap-1.5 rounded-full px-2.5 text-footnote font-semibold",
        cloud.phase === "offline" ? "bg-[color-mix(in_srgb,var(--sys-orange)_16%,transparent)] text-[var(--sys-orange)]" : "glass text-label-2",
        className,
      )}
    >
      <SyncIcon cloud={cloud} className="size-4" />
      {cloud.phase === "offline" ? "Offline" : cloud.pending ? cloud.pending : null}
    </button>
  );
}
