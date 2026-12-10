"use client";

import { LogOut, Mail, RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { discardRejected, sendEmailCode, signOut, syncNow, useCloud, verifyEmailCode } from "@/lib/cloud";
import { cn } from "@/lib/utils";
import { SyncIcon, syncLabel } from "../account-card";
import { Field, groupInputClass, Sheet } from "../sheet";
import { groupBodyClass, InfoRow, useSheetState } from "./shared";

const tableLabel: Record<string, string> = {
  trips: "Viagem",
  participants: "Participante",
  expenses: "Despesa",
  payments: "Pagamento",
  attachments: "Comprovante",
};

/** Login sem senha: o Supabase manda um código de 6 dígitos por e-mail. */
export function EmailLogin({ onDone, intro }: { onDone?: () => void; intro?: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Informe um e-mail válido.");
    setBusy(true);
    setError(undefined);
    try {
      await sendEmailCode(email);
      setStep("code");
      toast.success("Enviamos um código para o seu e-mail.");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await verifyEmailCode(email, code);
      toast.success("Pronto, você entrou.");
      onDone?.();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4">
      {intro && <p className="px-1 text-subhead text-label-2">{intro}</p>}
      {step === "email" ? (
        <Field label="Seu e-mail" htmlFor="login-email" hint="Sem senha: você recebe um código de acesso.">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="voce@email.com"
            className={groupInputClass}
          />
        </Field>
      ) : (
        <Field label={`Código enviado para ${email}`} htmlFor="login-code" hint="Confira também a caixa de spam.">
          <Input
            id="login-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 10))}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void verify();
              }
            }}
            placeholder="123456"
            autoFocus
            className={cn(groupInputClass, "money text-center text-title3 tracking-[0.3em]")}
          />
        </Field>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-debit-soft px-4 py-3 text-footnote text-debit">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {step === "email" ? (
          <Button type="button" variant="tinted" onClick={send} disabled={busy} className="flex-1">
            <Mail />
            {busy ? "Enviando…" : "Receber código"}
          </Button>
        ) : (
          <>
            <Button type="button" variant="secondary" onClick={() => setStep("email")} disabled={busy}>
              Trocar e-mail
            </Button>
            <Button type="button" variant="tinted" onClick={verify} disabled={busy || code.length < 6} className="flex-1">
              {busy ? "Conferindo…" : "Entrar"}
            </Button>
          </>
        )}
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
          <EmailLogin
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
