"use client";

import { LoaderCircle, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enrollTotp, mfaState, verifyTotp } from "@/lib/auth";
import { Field } from "../sheet";
import { Notice } from "../auth/auth-shell";

/** O Supabase manda o QR como SVG cru num data URL; vira um blob para a imagem abrir em qualquer navegador. */
function qrSource(value: string) {
  if (!value.startsWith("data:image/svg+xml")) return value;
  let svg = value.slice(value.indexOf(",") + 1);
  try {
    if (!svg.includes("<svg")) svg = decodeURIComponent(svg);
  } catch {}
  const start = svg.indexOf("<svg");
  if (start < 0) return value;
  return URL.createObjectURL(new Blob([svg.slice(start)], { type: "image/svg+xml" }));
}

/**
 * Segundo fator do painel: na primeira vez, cadastra um app autenticador
 * (Google Authenticator, 1Password, Authy…); depois, pede o código de 6 dígitos.
 */
export function MfaGate({ onVerified }: { onVerified: () => void }) {
  const [factorId, setFactorId] = useState<string>();
  const [enroll, setEnroll] = useState<{ qrCode: string; secret: string }>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    mfaState()
      .then(async (state) => {
        if (!alive) return;
        if (state.factorId) return setFactorId(state.factorId);
        const created = await enrollTotp();
        if (!alive) return;
        setFactorId(created.factorId);
        setEnroll({ qrCode: qrSource(created.qrCode), secret: created.secret });
      })
      .catch((failure: Error) => alive && setError(failure.message))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(undefined);
    try {
      await verifyTotp(factorId, code);
      onVerified();
    } catch (failure) {
      setError((failure as Error).message);
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-3">
        <span className="grid size-14 place-items-center rounded-full bg-tint-soft text-tint-text">
          <ShieldCheck className="size-7" />
        </span>
        <h1 className="text-[2rem] leading-tight font-bold tracking-[-0.025em]">Segundo fator</h1>
        <p className="text-callout text-pretty text-label-2">
          {enroll
            ? "O painel abre dados de todas as contas. Para entrar, cadastre um app autenticador no celular: leia o QR Code e digite o código."
            : "Digite o código de 6 dígitos do seu app autenticador."}
        </p>
      </div>
      {enroll && (
        <div className="grid justify-items-center gap-3 rounded-2xl bg-fill-4 p-4">
          {/* O QR vem do Supabase como SVG em data URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enroll.qrCode} alt="QR Code para o app autenticador" className="size-44 rounded-xl bg-white p-2" />
          <p className="text-center text-footnote text-label-2">
            Sem câmera? Digite a chave: <span className="font-mono text-label select-all">{enroll.secret}</span>
          </p>
        </div>
      )}
      <Field label="Código do app autenticador" htmlFor="mfa-code">
        <Input
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="123456"
          autoFocus
          className="money h-12 text-center text-title3 tracking-[0.3em]"
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" variant="tinted" size="lg" disabled={busy || code.length < 6}>
        {busy && <LoaderCircle className="animate-spin" />}
        Confirmar
      </Button>
    </form>
  );
}
