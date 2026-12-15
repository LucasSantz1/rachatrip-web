// Envia as notificações push (Web Push) que o banco colocou na fila.
//
// Chamadas:
//   { action: "flush" }  vem do banco (pg_net), com o cabeçalho x-rachatrip-secret
//   { action: "chave" }  vem do app (usuário logado): cria as chaves VAPID na
//                        primeira vez e devolve a chave pública
//
// As chaves VAPID nascem aqui (WebCrypto) e ficam no banco: a privada no Vault.
// Implantação: supabase functions deploy notificar --no-verify-jwt
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const CONTACT = Deno.env.get("PUSH_CONTACT") ?? "mailto:lucas.santannaa12@gmail.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const service = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const b64u = (buffer: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

async function keys(secret: string) {
  const { data, error } = await service.rpc("push_keys", { p_secret: secret });
  if (error) throw error;
  if (data?.public && data?.private) return data as { public: string; private: string };
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateKey = (await crypto.subtle.exportKey("jwk", pair.privateKey)).d!;
  const saved = await service.rpc("push_set_keys", { p_secret: secret, p_public: publicKey, p_private: privateKey });
  if (saved.error) throw saved.error;
  const again = await service.rpc("push_keys", { p_secret: secret });
  if (again.error) throw again.error;
  return again.data as { public: string; private: string };
}

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const first = (name?: string | null) => (name ?? "").trim().split(/\s+/)[0] || "Alguém";

interface Item {
  id: number;
  kind: "expense" | "payment_pending" | "payment_confirmed";
  payload: Record<string, string | number | null>;
  subscriptions: { endpoint: string; p256dh: string; auth: string; prefs: { payments?: boolean; expenses?: boolean } }[];
}

function message(item: Item) {
  const p = item.payload;
  const trip = String(p.trip ?? "Viagem");
  if (item.kind === "expense") {
    return { title: trip, body: `${first(p.actor as string)} lançou ${p.description} (${brl(Number(p.cents))}).`, url: "/app/despesas/", topic: "expenses" };
  }
  if (item.kind === "payment_pending") {
    return { title: trip, body: `${first(p.from as string)} registrou ${brl(Number(p.cents))} para você. Confirme se recebeu.`, url: "/app/acertos/", topic: "payments" };
  }
  return { title: trip, body: `${first(p.to as string)} confirmou o seu pagamento de ${brl(Number(p.cents))}.`, url: "/app/acertos/", topic: "payments" };
}

async function flush(secret: string) {
  const vapid = await keys(secret);
  const { data, error } = await service.rpc("push_take", { p_secret: secret });
  if (error) throw error;
  const gone: string[] = [];
  let sent = 0;
  for (const item of (data ?? []) as Item[]) {
    const note = message(item);
    for (const subscription of item.subscriptions) {
      if (subscription.prefs?.[note.topic as "payments" | "expenses"] === false) continue;
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          JSON.stringify({ title: note.title, body: note.body, url: note.url, tripId: item.payload.trip_id, tag: `${item.kind}-${item.id}` }),
          { vapidDetails: { subject: CONTACT, publicKey: vapid.public, privateKey: vapid.private }, TTL: 60 * 60 * 24, urgency: "normal" },
        );
        sent += 1;
      } catch (failure) {
        const status = (failure as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(subscription.endpoint);
        else console.error("push", status, (failure as Error).message);
      }
    }
  }
  if (gone.length) await service.rpc("push_forget", { p_secret: secret, p_endpoints: gone });
  return { sent, removed: gone.length };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Use POST." }, 405);
  const body = await request.json().catch(() => ({}));
  try {
    const { data: secret, error } = await service.rpc("push_secret");
    if (error || !secret) throw error ?? new Error("sem segredo");

    if (body.action === "flush") {
      const given = request.headers.get("x-rachatrip-secret") ?? "";
      if (!safeEqual(given, secret)) return reply({ error: "Não autorizado." }, 401);
      return reply(await flush(secret));
    }

    if (body.action === "chave") {
      // Só para quem entrou no app.
      const asUser = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } },
        auth: { persistSession: false },
      });
      const { data: user } = await asUser.auth.getUser();
      if (!user?.user || user.user.is_anonymous) return reply({ error: "Entre na sua conta para receber avisos." }, 401);
      const vapid = await keys(secret);
      return reply({ publicKey: vapid.public });
    }

    return reply({ error: "Ação desconhecida." }, 400);
  } catch (failure) {
    console.error("notificar", failure);
    return reply({ error: "Não consegui enviar os avisos agora." }, 500);
  }
});
