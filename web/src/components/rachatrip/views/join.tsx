"use client";

import { ArrowRight, Link2Off, LoaderCircle, ShieldCheck, UserPlus, UsersRound, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { joinWithCode, pendingInvite, rememberPendingInvite, signOut, useCloud } from "@/lib/cloud";
import { firstName } from "@/lib/format";
import { getState } from "@/lib/trip-store";
import { BrandMark, Wordmark } from "../brand";

const CODE = /^[pa]\.[0-9a-f-]{36}\.[A-Za-z0-9_-]{8,64}$/;

/** Tela que abre o link pessoal (p.…) ou o convite de administrador (a.…). */
export function JoinView() {
  const router = useRouter();
  const cloud = useCloud();
  const [code, setCode] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const raw = decodeURIComponent(window.location.hash.replace(/^#/, "")).trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o código só existe no navegador (hash da URL)
    setCode(CODE.test(raw) ? raw : null);
  }, []);

  const admin = code?.startsWith("a.");
  const signedIn = Boolean(cloud.user && !cloud.user.isAnonymous);
  const back = code ? encodeURIComponent(`/entrar/#${code}`) : "";

  // Sem conta: guarda o link para abrir sozinho depois do cadastro, mesmo
  // que a confirmação do e-mail abra em outra aba.
  useEffect(() => {
    if (code && cloud.authReady && !signedIn) rememberPendingInvite(code);
  }, [code, cloud.authReady, signedIn]);

  const join = async () => {
    if (!code) return;
    setBusy(true);
    setError(undefined);
    try {
      const { tripId, role } = await joinWithCode(code);
      window.history.replaceState(null, "", "/entrar/");
      const trip = getState().trips.find((item) => item.id === tripId);
      const me = trip?.participants.find((person) => person.id === trip.sync?.myParticipantId);
      toast.success(
        role === "participant"
          ? `Bem-vindo${me ? `, ${firstName(me.name)}` : ""}! Você está em “${trip?.name ?? "viagem"}”.`
          : `Você agora administra “${trip?.name ?? "a viagem"}”.`,
      );
      router.replace("/app/");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Voltou do cadastro ou do login com o link guardado: abre a viagem sem outro toque.
  const autoJoined = useRef(false);
  useEffect(() => {
    if (!code || !signedIn || autoJoined.current || pendingInvite() !== code) return;
    autoJoined.current = true;
    void join();
  });

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md animate-rise">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <BrandMark className="size-10" />
          <Wordmark />
        </div>
        <div className="surface grid gap-5 rounded-[1.75rem] p-6">
          {code === undefined || (code && cloud.enabled && !cloud.authReady) ? (
            <LoaderCircle className="mx-auto size-6 animate-spin text-label-2" aria-label="Carregando" />
          ) : !code || !cloud.enabled ? (
            <div className="grid justify-items-center gap-3 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-fill-3 text-label-2">
                <Link2Off className="size-7" />
              </span>
              <h1 className="text-title2 font-bold">Link inválido</h1>
              <p className="text-subhead text-label-2">
                {cloud.enabled ? "Confira se o link foi copiado inteiro ou peça um novo a quem organizou a viagem." : "A nuvem não está configurada nesta instalação."}
              </p>
              <Button variant="soft" asChild>
                <Link href="/">Conhecer o RachaTrip</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="grid justify-items-center gap-3 text-center">
                <span className="grid size-16 place-items-center rounded-full bg-tint-soft text-tint-text">
                  {admin ? <ShieldCheck className="size-8" /> : <UsersRound className="size-8" />}
                </span>
                <h1 className="text-title2 font-bold text-balance">{admin ? "Convite para administrar uma viagem" : "Você foi convidado para uma viagem"}</h1>
                <p className="text-subhead text-pretty text-label-2">
                  {admin
                    ? "Como administrador, você vê e edita tudo: despesas, pessoas, pagamentos e links."
                    : signedIn
                      ? "Acompanhe quanto você deve ou tem a receber, lance despesas do grupo e registre o que já pagou."
                      : "Para ver a sua parte, crie sua conta grátis ou entre na sua. Depois do login, a viagem abre sozinha."}
                </p>
              </div>

              {!navigator.onLine && (
                <p className="flex items-center gap-2 rounded-xl bg-fill-4 px-4 py-3 text-footnote text-label-2">
                  <WifiOff className="size-4 shrink-0" />
                  Para entrar pela primeira vez é preciso internet. Depois o app funciona offline.
                </p>
              )}

              {error && (
                <p role="alert" className="rounded-xl bg-debit-soft px-4 py-3 text-footnote text-debit">
                  {error}
                </p>
              )}

              {signedIn ? (
                <>
                  <Button size="lg" variant="tinted" onClick={join} disabled={busy}>
                    {busy ? <LoaderCircle className="animate-spin" /> : null}
                    {busy ? "Entrando…" : admin ? "Aceitar convite" : "Abrir a viagem"}
                    {!busy && <ArrowRight />}
                  </Button>
                  <p className="text-center text-footnote text-label-2">
                    Na conta {cloud.user?.email}.{" "}
                    <button type="button" onClick={() => signOut()} className="font-semibold text-tint-text underline underline-offset-2">
                      Usar outra conta
                    </button>
                  </p>
                </>
              ) : (
                <div className="grid gap-2">
                  <Button size="lg" variant="tinted" asChild>
                    <Link href={`/conta/?modo=criar&voltar=${back}`}>
                      <UserPlus />
                      Criar conta e abrir
                    </Link>
                  </Button>
                  <Button size="lg" variant="secondary" asChild>
                    <Link href={`/conta/?voltar=${back}`}>Já tenho conta</Link>
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        <p className="mt-4 text-center text-footnote text-label-2">Os dados da viagem ficam no aparelho e sincronizam quando há internet.</p>
      </div>
    </div>
  );
}
