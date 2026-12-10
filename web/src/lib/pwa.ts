// Registro do service worker (só no build de produção) e aviso de versão nova.
import { toast } from "sonner";

let registered = false;

export function registerServiceWorker() {
  if (registered || typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") return;
  registered = true;

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  const offerUpdate = (worker: ServiceWorker) => {
    toast("Nova versão do RachaTrip disponível.", {
      duration: Infinity,
      action: { label: "Atualizar", onClick: () => worker.postMessage("SKIP_WAITING") },
    });
  };

  const register = async () => {
    try {
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          // Primeira instalação: nada a avisar. Atualização: oferece recarregar.
          if (worker.state === "installed" && navigator.serviceWorker.controller) offerUpdate(worker);
        });
      });
      // Procura versão nova quando o app volta para a frente.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void registration.update().catch(() => undefined);
      });
    } catch {
      // Sem service worker o app funciona normalmente, só não abre offline.
    }
  };

  if (document.readyState === "complete") void register();
  else window.addEventListener("load", () => void register(), { once: true });
}
