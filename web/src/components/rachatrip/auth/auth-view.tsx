"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useState, useSyncExternalStore, ViewTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  emailProblem,
  googleEnabled,
  passwordProblem,
  requestPasswordReset,
  safeNext,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
} from "@/lib/auth";
import { signOut, useCloud } from "@/lib/cloud";
import { cn } from "@/lib/utils";
import { Field } from "../sheet";
import { Turnstile } from "../turnstile";
import { AuthArt } from "./auth-art";
import { AuthCard, AuthShell, Notice } from "./auth-shell";

type Mode = "entrar" | "criar" | "esqueci";

/** Só a troca entre entrar e criar anima a troca de lado; digitar e erros, não. */
const SWAP = { "trocar-lado": "trocar-lado", default: "none" };

const TITLES: Record<Mode, string> = { entrar: "Entrar na sua conta", criar: "Criar uma conta", esqueci: "Esqueci a senha" };

function nothingToListen() {
  return () => undefined;
}

/** /conta/?modo=criar abre direto em "Criar conta"; ?voltar=/acertos/ volta para lá. A página é estática: lê no navegador. */
function useAddress() {
  const mode = useSyncExternalStore<Mode>(
    nothingToListen,
    () => (new URLSearchParams(window.location.search).get("modo") === "criar" ? "criar" : "entrar"),
    () => "entrar",
  );
  const next = useSyncExternalStore(
    nothingToListen,
    () => safeNext(new URLSearchParams(window.location.search).get("voltar"), "/app/"),
    () => "/app/",
  );
  return { mode, next };
}

/**
 * Entrar, criar conta e esqueci a senha, com a mesma estrutura da tela da
 * eficiência energética (cartão + desenho que trocam de lado) no visual do
 * RachaTrip. A conta é opcional: serve para compartilhar viagens e abrir em
 * outro aparelho. Campos com `autocomplete` certo, para o gerenciador de senhas.
 */
export function AuthView() {
  const cloud = useCloud();
  const router = useRouter();
  const address = useAddress();
  const [chosen, setChosen] = useState<Mode>();
  const mode = chosen ?? address.mode;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [captcha, setCaptcha] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  const swap = (next: Mode) => {
    startTransition(() => {
      addTransitionType("trocar-lado");
      setChosen(next);
      setError(undefined);
      setDone(undefined);
    });
    requestAnimationFrame(() => document.getElementById("auth-title")?.focus());
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    const problem = emailProblem(email) ?? (mode === "esqueci" ? null : mode === "criar" ? passwordProblem(password) : password ? null : "Digite a sua senha.");
    if (problem) return setError(problem);
    if (mode === "criar" && !agree) return setError("Para criar a conta, aceite os Termos de uso e a Política de privacidade.");
    setBusy(true);
    try {
      if (mode === "entrar") {
        await signInWithPassword(email, password, captcha);
        router.replace(address.next);
        return;
      }
      if (mode === "criar") {
        const needsConfirmation = await signUpWithPassword(email, password, captcha);
        setPassword("");
        if (!needsConfirmation) {
          router.replace(address.next);
          return;
        }
        setDone(
          `Mandamos um link para ${email.trim()}. Abra o e-mail e toque no link para confirmar a conta. Pode demorar alguns minutos; veja também o spam.`,
        );
        return;
      }
      await requestPasswordReset(email, captcha);
      setDone(`Se ${email.trim()} tiver conta, chega um link para criar uma senha nova.`);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
      setAttempt((value) => value + 1);
    }
  };

  let content: ReactNode;
  if (!cloud.enabled) {
    content = (
      <Notice>
        A conta ainda não está ligada nesta instalação, então o RachaTrip não pode ser aberto.{" "}
        <Link href="/" className="font-semibold text-tint-text underline underline-offset-2">
          Voltar para o início
        </Link>
      </Notice>
    );
  } else if (cloud.user && !cloud.user.isAnonymous) {
    content = (
      <div className="grid gap-4">
        <h1 id="auth-title" tabIndex={-1} className="text-title1 font-bold tracking-tight">
          Você já entrou
        </h1>
        <Notice>Você está na conta {cloud.user.email}.</Notice>
        <Button size="lg" variant="tinted" onClick={() => router.replace(address.next)}>
          Abrir o RachaTrip
        </Button>
        <Button variant="secondary" onClick={() => signOut()}>
          Sair e usar outra conta
        </Button>
      </div>
    );
  } else {
    content = (
      <div className="w-full">
        {mode !== "esqueci" && (
          // Entrar | Criar conta, à vista no alto do cartão, como nos apps da Apple.
          <div role="group" aria-label="Entrar ou criar conta" className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-fill-3 p-1">
            {(["entrar", "criar"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => mode !== option && swap(option)}
                className={cn(
                  "h-10 rounded-[0.6rem] text-subhead font-semibold transition-[background-color,box-shadow,color]",
                  mode === option ? "bg-elevated text-label shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)]" : "text-label-2 hover:text-label",
                )}
              >
                {option === "entrar" ? "Entrar" : "Criar conta"}
              </button>
            ))}
          </div>
        )}
        <h1 id="auth-title" tabIndex={-1} className="text-[2rem] leading-tight font-bold tracking-[-0.025em] outline-none">
          {TITLES[mode]}
        </h1>
        <p className="mt-2 text-callout text-pretty text-label-2">
          {mode === "esqueci"
            ? "Mandamos um link para você criar uma senha nova."
            : cloud.user?.isAnonymous
              ? "O acesso sem conta acabou. Crie sua conta ou entre na sua para continuar."
              : mode === "criar"
                ? "É de graça. Com a conta, suas viagens ficam salvas e você abre tudo em qualquer celular."
                : "Entre para abrir suas viagens e as que compartilharam com você."}
        </p>

        {done ? (
          <div className="mt-6 grid gap-4">
            <Notice tone="success">{done}</Notice>
            <Button variant="secondary" onClick={() => swap("entrar")}>
              Voltar para entrar
            </Button>
          </div>
        ) : (
          <>
            {googleEnabled && mode !== "esqueci" && (
              <div className="mt-6 grid gap-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={busy}
                  onClick={async () => {
                    setError(undefined);
                    try {
                      await signInWithGoogle(address.next);
                    } catch (failure) {
                      setError((failure as Error).message);
                    }
                  }}
                >
                  Continuar com o Google
                </Button>
                <div className="flex items-center gap-3 text-footnote text-label-3" aria-hidden="true">
                  <span className="h-px flex-1 bg-separator" />
                  ou com e-mail
                  <span className="h-px flex-1 bg-separator" />
                </div>
              </div>
            )}
            <form onSubmit={submit} noValidate className="mt-6 grid gap-5">
              <Field label="E-mail" htmlFor="auth-email">
                <Input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete={mode === "criar" ? "email" : "username"}
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="voce@email.com"
                  required
                  className="h-12"
                />
              </Field>
              {mode !== "esqueci" && (
                <Field label="Senha" htmlFor="auth-password" hint={mode === "criar" ? "Pelo menos 8 caracteres, com letras e números." : undefined}>
                  <div className="relative">
                    <Input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "criar" ? "new-password" : "current-password"}
                      maxLength={72}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      className="h-12 pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-pressed={showPassword}
                      className="absolute top-0.5 right-0.5 grid size-11 place-items-center rounded-[0.65rem] text-label-2 hover:bg-fill-3 hover:text-label"
                    >
                      {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
                      <span className="sr-only">{showPassword ? "Esconder a senha" : "Mostrar a senha"}</span>
                    </button>
                  </div>
                </Field>
              )}
              {mode === "criar" && (
                <div className="grid gap-2">
                  <label className="flex min-h-11 items-start gap-3 text-subhead">
                    <Checkbox checked={agree} onCheckedChange={(value) => setAgree(value === true)} className="mt-0.5" aria-label="Concordo com os termos" />
                    <span>
                      Li e concordo com os{" "}
                      <Link href="/termos/" target="_blank" rel="noopener noreferrer" className="font-semibold text-tint-text underline underline-offset-2">
                        Termos de uso
                      </Link>{" "}
                      e a{" "}
                      <Link href="/privacidade/" target="_blank" rel="noopener noreferrer" className="font-semibold text-tint-text underline underline-offset-2">
                        Política de privacidade
                      </Link>
                      .
                    </span>
                  </label>
                  {/* O detalhe fica no momento de concordar (LGPD: finalidade clara), fechado para não pesar. */}
                  <details className="ml-9 text-footnote text-label-2">
                    <summary className="min-h-11 cursor-pointer content-center font-semibold text-tint-text underline underline-offset-2">
                      O que fica guardado?
                    </summary>
                    <p className="mt-1 text-pretty">
                      Seu e-mail, as viagens que você cria ou em que entra, despesas, pagamentos e comprovantes. Chave Pix e telefone ficam
                      criptografados. A senha só existe como código (hash), nem nós vemos. O dono do RachaTrip pode abrir os dados para dar
                      suporte, e cada acesso fica registrado. Você pode pedir para apagar tudo quando quiser.
                    </p>
                  </details>
                </div>
              )}
              <Turnstile onToken={setCaptcha} resetKey={attempt || undefined} />
              {error && <Notice tone="error">{error}</Notice>}
              <Button type="submit" variant="tinted" size="lg" disabled={busy} className="w-full">
                {busy && <LoaderCircle className="animate-spin" />}
                {busy ? "Um momento…" : mode === "entrar" ? "Entrar" : mode === "criar" ? "Criar conta" : "Mandar o link"}
              </Button>
            </form>
          </>
        )}

        <nav aria-label="Outras opções" className="mt-6 flex flex-col items-start gap-1 border-t border-separator pt-4">
          {mode === "esqueci" && (
            <button type="button" onClick={() => swap("entrar")} className="min-h-11 text-subhead font-semibold text-tint-text underline underline-offset-2">
              Voltar para entrar
            </button>
          )}
          {mode === "entrar" && (
            <button type="button" onClick={() => swap("esqueci")} className="min-h-11 text-subhead font-semibold text-tint-text underline underline-offset-2">
              Esqueci a senha
            </button>
          )}
          <Link href="/" className="min-h-11 content-center text-subhead text-label-2 underline underline-offset-2">
            Conhecer o RachaTrip
          </Link>
        </nav>
      </div>
    );
  }

  // Criar conta: o cartão vai para a direita e o desenho para a esquerda,
  // deslizando. No celular é uma coluna só; com movimento reduzido, troca direto.
  const creating = mode === "criar";
  return (
    <AuthShell>
      <div
        className={cn(
          "grid flex-1 grid-cols-[minmax(0,1fr)] items-center gap-12 lg:gap-16",
          creating ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]" : "lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]",
        )}
      >
        <ViewTransition name="auth-card" update={SWAP}>
          <AuthCard className={cn("mx-auto w-full max-w-[30rem] animate-rise", creating && "lg:order-2")}>{content}</AuthCard>
        </ViewTransition>
        <ViewTransition name="auth-art" update={SWAP}>
          <div className={creating ? "lg:order-1" : ""}>
            <AuthArt mode={creating ? "criar" : "entrar"} />
          </div>
        </ViewTransition>
      </div>
    </AuthShell>
  );
}
