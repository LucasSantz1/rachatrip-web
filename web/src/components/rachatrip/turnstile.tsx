"use client";

import { useEffect, useRef } from "react";
import { turnstileSiteKey } from "@/lib/auth";

interface TurnstileApi {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile() {
  loading ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => {
      loading = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Verificação anti-robô do Cloudflare (Turnstile). Quase sempre invisível: só
 * pede um clique quando desconfia. Sem a chave do site configurada, não aparece
 * e o Supabase também não deve exigir CAPTCHA.
 */
export function Turnstile({ onToken, resetKey }: { onToken: (token: string | undefined) => void; resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string>(undefined);
  const callback = useRef(onToken);
  useEffect(() => {
    callback.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!turnstileSiteKey || !box.current) return;
    let alive = true;
    loadTurnstile()
      .then((api) => {
        if (!alive || !box.current) return;
        widget.current = api.render(box.current, {
          sitekey: turnstileSiteKey,
          language: "pt-br",
          appearance: "interaction-only",
          callback: (token: string) => callback.current(token),
          "expired-callback": () => callback.current(undefined),
          "error-callback": () => callback.current(undefined),
        });
      })
      .catch(() => callback.current(undefined));
    return () => {
      alive = false;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
  }, []);

  // Cada token vale uma vez: depois de usar, pede outro.
  useEffect(() => {
    if (resetKey === undefined || !widget.current) return;
    callback.current(undefined);
    window.turnstile?.reset(widget.current);
  }, [resetKey]);

  if (!turnstileSiteKey) return null;
  return <div ref={box} className="flex min-h-0 justify-center empty:hidden" />;
}
