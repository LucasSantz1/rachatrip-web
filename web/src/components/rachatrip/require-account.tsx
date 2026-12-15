"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { pendingInvite, useCloud } from "@/lib/cloud";
import { LaunchScreen } from "./app-shell";

/**
 * Trava do app: sem uma conta de verdade (e-mail e senha ou Google), manda
 * para /conta/ e volta para a mesma tela depois do login. Quem sai da conta
 * volta para a página inicial. O banco confere de novo (RLS): uma sessão
 * anônima não vê nenhuma viagem.
 */
export function RequireAccount({ children }: { children: ReactNode }) {
  const cloud = useCloud();
  const router = useRouter();
  const hadUser = useRef(false);
  const signedIn = Boolean(cloud.authReady && cloud.user && !cloud.user.isAnonymous);

  useEffect(() => {
    if (!cloud.authReady) return;
    if (signedIn) {
      hadUser.current = true;
      // Link aberto antes de criar a conta: continua de onde parou.
      const invite = pendingInvite();
      if (invite) router.replace(`/entrar/#${invite}`);
      return;
    }
    if (hadUser.current || !cloud.enabled) {
      router.replace("/");
      return;
    }
    const here = `${window.location.pathname}${window.location.search}`;
    router.replace(`/conta/?voltar=${encodeURIComponent(here)}`);
  }, [cloud.authReady, cloud.enabled, signedIn, router]);

  if (!signedIn) return <LaunchScreen />;
  return children;
}
