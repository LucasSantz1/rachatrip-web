// Ações de suporte do painel do dono do sistema, que precisam da chave de
// serviço (service_role): bloquear, desbloquear e excluir contas, gerar link de
// acesso e abrir comprovantes. Antes de tudo confere, com o token de quem
// chamou, se é o dono do sistema com o segundo fator (aal2). Cada ação fica
// registrada em private.admin_audit.
//
// Implantação: supabase functions deploy admin-suporte --no-verify-jwt
// (a função confere o token sozinha, pelo banco).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Use POST." }, 405);

  const asAdmin = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: who, error: whoError } = await asAdmin.rpc("admin_whoami");
  if (whoError || !who?.is_admin || who.aal !== "aal2") {
    return reply({ error: "Acesso restrito ao dono do sistema, com o segundo fator." }, 403);
  }

  const service = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const body = await request.json().catch(() => ({}));
  const { action, userId, attachmentId } = body as { action?: string; userId?: string; attachmentId?: string };
  const record = (name: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) =>
    asAdmin.rpc("admin_record", { p_action: name, p_target_type: targetType, p_target_id: targetId, p_details: details });

  try {
    if (action === "ban" || action === "unban") {
      if (!userId || !UUID.test(userId)) return reply({ error: "Conta inválida." }, 400);
      if (userId === (await asAdmin.auth.getUser()).data.user?.id) return reply({ error: "Você não pode bloquear a própria conta." }, 400);
      const { error } = await service.auth.admin.updateUserById(userId, { ban_duration: action === "ban" ? "876000h" : "none" });
      if (error) throw error;
      await record(action === "ban" ? "user.banned" : "user.unbanned", "user", userId);
      return reply({ ok: true });
    }

    if (action === "delete") {
      if (!userId || !UUID.test(userId)) return reply({ error: "Conta inválida." }, 400);
      const { data: trips, error } = await asAdmin.rpc("admin_prepare_user_deletion", { p_user: userId });
      if (error) return reply({ error: error.message }, 400);
      for (const trip of (trips ?? []) as string[]) {
        const { data: files } = await service.storage.from("receipts").list(trip, { limit: 1000 });
        if (files?.length) await service.storage.from("receipts").remove(files.map((file) => `${trip}/${file.name}`));
      }
      const removed = await service.auth.admin.deleteUser(userId);
      if (removed.error) throw removed.error;
      await record("user.deleted", "user", userId, { deleted_trips: trips ?? [] });
      return reply({ ok: true, deletedTrips: trips ?? [] });
    }

    if (action === "access_link") {
      if (!userId || !UUID.test(userId)) return reply({ error: "Conta inválida." }, 400);
      const { data: found, error } = await service.auth.admin.getUserById(userId);
      if (error || !found.user?.email) return reply({ error: "Esta conta não tem e-mail." }, 400);
      const origin = request.headers.get("origin") ?? "";
      if (!/^https?:\/\/[^/]+$/.test(origin)) return reply({ error: "Origem inválida." }, 400);
      const link = await service.auth.admin.generateLink({ type: "recovery", email: found.user.email });
      if (link.error) throw link.error;
      await record("user.access_link", "user", userId);
      const url = `${origin}/conta/confirmar/?token_hash=${encodeURIComponent(link.data.properties.hashed_token)}&type=recovery`;
      return reply({ url });
    }

    if (action === "receipt_url") {
      if (!attachmentId || !UUID.test(attachmentId)) return reply({ error: "Comprovante inválido." }, 400);
      // admin_attachment confere e registra o acesso.
      const { data, error } = await asAdmin.rpc("admin_attachment", { p_attachment: attachmentId });
      if (error) return reply({ error: error.message }, 400);
      const signed = await service.storage.from("receipts").createSignedUrl(data.storage_path, 300);
      if (signed.error) throw signed.error;
      return reply({ url: signed.data.signedUrl, mimeType: data.mime_type });
    }

    return reply({ error: "Ação desconhecida." }, 400);
  } catch (failure) {
    console.error("admin-suporte", action, failure);
    return reply({ error: "Não consegui concluir a ação agora." }, 500);
  }
});
