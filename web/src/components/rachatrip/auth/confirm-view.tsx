"use client";

import { CircleCheck, Eye, EyeOff, LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { completeAuthRedirect, passwordProblem, takeNext, updatePassword, type AuthReturn } from "@/lib/auth";
import { Field } from "../sheet";
import { AuthCard, AuthShell, Notice } from "./auth-shell";

type Stage = { kind: "working" } | { kind: "error"; message: string } | { kind: "done"; type: AuthReturn } | { kind: "password" } | { kind: "saved" };

/**
 * Para onde voltam os links do e-mail (confirmar conta, criar senha nova) e o
 * login com Google. Troca o código por uma sessão e some com ele da barra de
 * endereço, para não ficar no histórico.
 */
export function ConfirmView() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ kind: "working" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    window.history.replaceState(null, "", "/conta/confirmar/");
    completeAuthRedirect(search, hash)
      .then((type) => {
        if (type === "recovery") return setStage({ kind: "password" });
        if (type === "login") return router.replace(takeNext("/app/"));
        setStage({ kind: "done", type });
      })
      .catch((failure: Error) => setStage({ kind: "error", message: failure.message }));
  }, [router]);

  return (
    <AuthShell back={{ href: "/conta/", label: "Voltar para a conta" }}>
      <div className="grid flex-1 place-items-center">
        <AuthCard className="w-full max-w-[30rem] animate-rise">
          {stage.kind === "working" && (
            <div className="grid justify-items-center gap-3 py-6 text-center">
              <LoaderCircle className="size-7 animate-spin text-label-2" />
              <p className="text-callout text-label-2">Conferindo o link…</p>
            </div>
          )}
          {stage.kind === "error" && (
            <div className="grid gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-debit-soft text-debit">
                <TriangleAlert className="size-7" />
              </span>
              <h1 className="text-title1 font-bold tracking-tight">Não deu certo</h1>
              <Notice tone="error">{stage.message}</Notice>
              <Button asChild variant="tinted" size="lg">
                <Link href="/conta/">Voltar para entrar</Link>
              </Button>
            </div>
          )}
          {stage.kind === "done" && (
            <div className="grid gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-credit-soft text-credit">
                <CircleCheck className="size-7" />
              </span>
              <h1 className="text-title1 font-bold tracking-tight">{stage.type === "email_change" ? "E-mail alterado" : "Conta confirmada"}</h1>
              <p className="text-callout text-label-2">Pronto. Agora você pode compartilhar viagens e abrir tudo em outro celular.</p>
              <Button variant="tinted" size="lg" onClick={() => router.replace(takeNext("/app/"))}>
                Abrir o RachaTrip
              </Button>
            </div>
          )}
          {stage.kind === "password" && <NewPassword onSaved={() => setStage({ kind: "saved" })} />}
          {stage.kind === "saved" && (
            <div className="grid gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-credit-soft text-credit">
                <CircleCheck className="size-7" />
              </span>
              <h1 className="text-title1 font-bold tracking-tight">Senha nova salva</h1>
              <p className="text-callout text-label-2">Use a senha nova da próxima vez que entrar.</p>
              <Button variant="tinted" size="lg" onClick={() => router.replace("/app/")}>
                Abrir o RachaTrip
              </Button>
            </div>
          )}
        </AuthCard>
      </div>
    </AuthShell>
  );
}

function NewPassword({ onSaved }: { onSaved: () => void }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    try {
      await updatePassword(password);
      onSaved();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <div>
        <h1 className="text-[2rem] leading-tight font-bold tracking-[-0.025em]">Crie uma senha nova</h1>
        <p className="mt-2 text-callout text-label-2">Escolha uma senha que você não usa em outros sites.</p>
      </div>
      <Field label="Senha nova" htmlFor="new-password" hint="Pelo menos 8 caracteres, com letras e números.">
        <div className="relative">
          <Input
            id="new-password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            maxLength={72}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
            className="h-12 pr-12"
          />
          <button
            type="button"
            onClick={() => setShow((value) => !value)}
            aria-pressed={show}
            className="absolute top-0.5 right-0.5 grid size-11 place-items-center rounded-[0.65rem] text-label-2 hover:bg-fill-3 hover:text-label"
          >
            {show ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
            <span className="sr-only">{show ? "Esconder a senha" : "Mostrar a senha"}</span>
          </button>
        </div>
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" variant="tinted" size="lg" disabled={busy}>
        {busy ? "Salvando…" : "Salvar senha nova"}
      </Button>
    </form>
  );
}
