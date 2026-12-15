"use client";

import { Bell, BellOff, LayoutDashboard, LogOut, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { whoAmI } from "@/lib/admin";
import { discardRejected, signOut, syncNow, useCloud } from "@/lib/cloud";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { cn } from "@/lib/utils";
import { SyncIcon, syncLabel } from "../account-card";
import { Sheet } from "../sheet";
import { groupBodyClass, InfoRow, useSheetState } from "./shared";

const tableLabel: Record<string, string> = {
  trips: "Viagem",
  participants: "Participante",
  expenses: "Despesa",
  payments: "Pagamento",
  attachments: "Comprovante",
};

/** Convite para entrar ou criar conta (a tela fica em /conta/). */
export function LoginPrompt({ intro, next }: { intro?: string; next?: string }) {
  const back = next ?? (typeof window === "undefined" ? "/" : window.location.pathname);
  const query = `voltar=${encodeURIComponent(back)}`;
  return (
    <div className="grid gap-3">
      {intro && <p className="px-1 text-subhead text-label-2">{intro}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="tinted">
          <Link href={`/conta/?${query}`}>Entrar</Link>
        </Button>
        <Button asChild variant="soft">
          <Link href={`/conta/?modo=criar&${query}`}>Criar conta</Link>
        </Button>
      </div>
    </div>
  );
}

export function AccountSheet() {
  const cloud = useCloud();
  const sheet = useSheetState();
  const [syncing, setSyncing] = useState(false);
  const user = cloud.user;

  return (
    <Sheet open={sheet.open} onOpenChange={sheet.onOpenChange} title="Conta e sincronização" submitLabel="" onSubmit={() => undefined} readOnly>
      {!cloud.enabled ? (
        <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">
          A nuvem não está configurada nesta instalação. Tudo continua salvo neste navegador.
        </p>
      ) : !user || user.isAnonymous ? (
        <>
          {user?.isAnonymous && (
            <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">
              Você entrou por um link pessoal, sem conta. Entre com seu e-mail para criar e compartilhar suas próprias viagens. As viagens dos links
              continuam com você.
            </p>
          )}
          <LoginPrompt
            intro={user ? undefined : "Entre para compartilhar viagens, mandar links para cada pessoa e acessar de outros aparelhos."}
          />
        </>
      ) : null}

      {user && (
        <>
          <div className={groupBodyClass}>
            {!user.isAnonymous && <InfoRow label="Conta">{user.email}</InfoRow>}
            <InfoRow label="Sincronização">
              <span className="flex items-center gap-1.5">
                <SyncIcon cloud={cloud} className="size-4" />
                {syncLabel(cloud)}
              </span>
            </InfoRow>
            {cloud.lastSyncedAt && (
              <InfoRow label="Última vez">
                {new Date(cloud.lastSyncedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </InfoRow>
            )}
          </div>
          {cloud.message && cloud.phase === "error" && (
            <p className="rounded-xl bg-debit-soft px-4 py-3 text-footnote text-debit">{cloud.message}</p>
          )}
          <Button
            type="button"
            variant="soft"
            disabled={syncing}
            onClick={async () => {
              setSyncing(true);
              const ok = await syncNow({ full: true });
              setSyncing(false);
              if (ok) toast.success("Dados atualizados.");
              else if (!navigator.onLine) toast("Sem internet. As alterações ficam guardadas e vão assim que a conexão voltar.");
            }}
          >
            <RefreshCw className={cn(syncing && "animate-spin")} />
            Forçar atualização agora
          </Button>
          <p className="-mt-2 px-4 text-footnote text-label-2">
            Sem internet, o app continua funcionando e guarda as alterações. Quando a conexão volta, ele envia tudo sozinho.
          </p>
          <PushSettings />
          {!user.isAnonymous && <AdminLink />}
        </>
      )}

      {cloud.rejected.length > 0 && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Alterações recusadas pelo servidor</span>
          <ul className="surface overflow-hidden rounded-2xl">
            {cloud.rejected.map((item) => (
              <li key={item.key} className="flex items-start gap-3 border-b border-separator px-4 py-3 last:border-0">
                <span className="grid min-w-0 flex-1">
                  <strong className="text-subhead font-semibold">
                    {tableLabel[item.table] ?? item.table} {item.row.deleted_at ? "excluído(a)" : "alterado(a)"}
                  </strong>
                  <span className="text-footnote text-label-2">{item.error}</span>
                </span>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Descartar aviso" onClick={() => discardRejected(item.key)}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
          <p className="px-4 text-footnote text-label-2">O app já voltou a mostrar o que está salvo na nuvem.</p>
        </div>
      )}

      {user && (
        <Button
          type="button"
          variant="destructive"
          onClick={async () => {
            const warning = cloud.pending
              ? `Ainda há ${cloud.pending} alteração(ões) sem enviar. Se sair agora, elas serão perdidas. Sair mesmo assim?`
              : "Sair desta conta? As viagens compartilhadas saem deste aparelho (continuam na nuvem).";
            if (!window.confirm(warning)) return;
            await signOut();
            sheet.close();
          }}
        >
          <LogOut />
          Sair
        </Button>
      )}
    </Sheet>
  );
}

/** Avisos no celular: pagamento para confirmar, pagamento confirmado e despesa nova. */
function PushSettings() {
  const [state, setState] = useState<PushState>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    pushState().then((value) => alive && setState(value));
    return () => {
      alive = false;
    };
  }, []);

  if (!state || state === "unsupported") return null;
  return (
    <div className="grid gap-1.5">
      <span className="px-4 text-footnote font-semibold text-label-2">Avisos no celular</span>
      <div className="surface grid gap-3 rounded-2xl p-4">
        {state === "needs-install" ? (
          <p className="text-subhead text-label-2">
            No iPhone, os avisos só chegam com o app instalado: no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra o
            RachaTrip por lá e ative aqui.
          </p>
        ) : state === "denied" ? (
          <p className="text-subhead text-label-2">Os avisos estão bloqueados para este site. Libere nas configurações do navegador.</p>
        ) : (
          <>
            <p className="text-subhead text-label-2">
              {state === "on"
                ? "Ligados neste aparelho: pagamento para você confirmar, pagamento confirmado e despesa nova em que você participa."
                : "Receba um aviso quando alguém registrar um pagamento para você confirmar ou lançar uma despesa com você."}
            </p>
            <Button
              type="button"
              variant={state === "on" ? "secondary" : "soft"}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  if (state === "on") await disablePush();
                  else await enablePush();
                  setState(await pushState());
                  toast.success(state === "on" ? "Avisos desligados." : "Avisos ligados.");
                } catch (failure) {
                  toast.error((failure as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {state === "on" ? <BellOff /> : <Bell />}
              {state === "on" ? "Desligar avisos" : "Ligar avisos"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Atalho para o painel, só para o dono do sistema. */
function AdminLink() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let alive = true;
    whoAmI()
      .then((who) => alive && setAdmin(who.is_admin))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!admin) return null;
  return (
    <Button asChild variant="secondary">
      <Link href="/admin/">
        <LayoutDashboard />
        Painel do sistema
      </Link>
    </Button>
  );
}
