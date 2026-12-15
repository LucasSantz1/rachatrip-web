"use client";

import { ArrowRight, Link2Off, LoaderCircle, ShieldCheck, UsersRound, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { joinWithCode, useCloud } from "@/lib/cloud";
import { firstName } from "@/lib/format";
import { getState } from "@/lib/trip-store";
import { BrandMark, Wordmark } from "../brand";
import { LoginPrompt } from "../editors/account";
import { Turnstile } from "../turnstile";

const CODE = /^[pa]\.[0-9a-f-]{36}\.[A-Za-z0-9_-]{8,64}$/;

/** Tela que abre o link pessoal (p.…) ou o convite de administrador (a.…). */
export function JoinView() {
  const router = useRouter();
  const cloud = useCloud();
  const [code, setCode] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [captcha, setCaptcha] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const raw = decodeURIComponent(window.location.hash.replace(/^#/, "")).trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o código só existe no navegador (hash da URL)
    setCode(CODE.test(raw) ? raw : null);
  }, []);

  const admin = code?.startsWith("a.");
  const needsEmail = admin && (!cloud.user || cloud.user.isAnonymous);

  const join = async () => {
    if (!code) return;
    setBusy(true);
    setError(undefined);
    try {
      const { tripId, role } = await joinWithCode(code, captcha);
      window.history.replaceState(null, "", "/entrar/");
      const trip = getState().trips.find((item) => item.id === tripId);
      const me = trip?.participants.find((person) => person.id === trip.sync?.myParticipantId);
      toast.success(
        role === "participant"
          ? `Bem-vindo${me ? `, ${firstName(me.name)}` : ""}! Você está em “${trip?.name ?? "viagem"}”.`
          : `Você agora administra “${trip?.name ?? "a viagem"}”.`,
      );
      router.replace("/");
    } catch (failure) {
      setError((failure as Error).message);
      setAttempt((value) => value + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md animate-rise">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <BrandMark className="size-10" />
          <Wordmark />
        </div>
        <div className="surface grid gap-5 rounded-[1.75rem] p-6">
          {code === undefined ? (
            <LoaderCircle className="mx-auto size-6 animate-spin text-label-2" />
          ) : !code || !cloud.enabled ? (
            <div className="grid justify-items-center gap-3 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-fill-3 text-label-2">
                <Link2Off className="size-7" />
              </span>
              <h1 className="text-title2 font-bold">Link inválido</h1>
              <p className="text-subhead text-label-2">
                {cloud.enabled ? "Confira se o link foi copiado inteiro ou peça um novo a quem organizou a viagem." : "A nuvem não está configurada nesta instalação."}
              </p>
              <Button variant="soft" onClick={() => router.replace("/")}>
                Abrir o RachaTrip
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
                    : "Acompanhe quanto você deve ou tem a receber, lance despesas do grupo e registre o que já pagou. Não precisa criar conta."}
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

              {needsEmail ? (
                <LoginPrompt intro="Entre na sua conta (ou crie uma) para aceitar o convite." next={`/entrar/#${code}`} />
              ) : (
                <>
                  {!cloud.user && <Turnstile onToken={setCaptcha} resetKey={attempt || undefined} />}
                  <Button size="lg" variant="tinted" onClick={join} disabled={busy || !cloud.authReady}>
                    {busy ? <LoaderCircle className="animate-spin" /> : null}
                    {busy ? "Entrando…" : admin ? "Aceitar convite" : "Abrir a viagem"}
                    {!busy && <ArrowRight />}
                  </Button>
                  {!admin && !cloud.user && (
                    <Link href={`/conta/?voltar=${encodeURIComponent(`/entrar/#${code}`)}`} className="text-center text-footnote font-semibold text-tint-text">
                      Já tenho conta: entrar
                    </Link>
                  )}
                </>
              )}
            </>
          )}
        </div>
        <p className="mt-4 text-center text-footnote text-label-2">Os dados da viagem ficam no aparelho e sincronizam quando há internet.</p>
      </div>
    </div>
  );
}
