"use client";

// Notificações push (Web Push): o navegador cria a inscrição e o banco guarda.
// No iPhone, só funciona com o app instalado na tela de início (iOS 16.4+).
import { friendlyError, getSupabase } from "./supabase.ts";

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function toKey(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function registration() {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  if (isIos() && !isStandalone()) return "needs-install";
  if (!("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await registration();
  if (!reg) return "unsupported";
  return (await reg.pushManager.getSubscription()) ? "on" : "off";
}

async function publicKey() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("A nuvem não está configurada.");
  const { data } = await supabase.rpc("push_public_key");
  if (typeof data === "string" && data) return data;
  const created = await supabase.functions.invoke<{ publicKey?: string; error?: string }>("notificar", { body: { action: "chave" } });
  if (created.error || !created.data?.publicKey) throw new Error(created.data?.error ?? "Não consegui ativar os avisos agora.");
  return created.data.publicKey;
}

export async function enablePush() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("A nuvem não está configurada.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Os avisos foram bloqueados. Libere nas configurações do navegador.");
  const reg = await registration();
  if (!reg) throw new Error("Instale o app (ou abra a versão publicada) para receber avisos.");
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(await publicKey()) }));
  const json = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw new Error(friendlyError(error));
}

export async function disablePush() {
  const reg = await registration();
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return;
  await getSupabase()?.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}
