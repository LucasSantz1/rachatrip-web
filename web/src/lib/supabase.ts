"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PullResult, Remote, RemoteResult } from "./sync/engine.ts";
import type { Row, Table } from "./sync/rows.ts";

// A URL e a chave publicável podem ficar no navegador: o que protege os
// dados são as regras de acesso (RLS) do banco. Sem essas variáveis o app
// funciona só neste aparelho, como antes.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const cloudEnabled = Boolean(url && key);
export const RECEIPTS_BUCKET = "receipts";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!cloudEnabled || typeof window === "undefined") return null;
  client ??= createClient(url!, key!, {
    // PKCE: o login com Google volta com ?code= e só vale neste navegador.
    // detectSessionInUrl desligado: /conta/confirmar/ trata o retorno à mão.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce", storageKey: "rachatrip.auth" },
  });
  return client;
}

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  statusCode?: string | number;
  name?: string;
}

/** Falha de conexão (tenta de novo depois) ou recusa do servidor (não adianta repetir). */
export function isNetworkError(error: ErrorLike | null | undefined) {
  if (!error) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const message = `${error.name ?? ""} ${error.message ?? ""}`;
  return (
    /RetryableFetch|failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|aborted/i.test(message) ||
    error.code === "PGRST301" ||
    Number(error.status ?? error.statusCode) >= 500 ||
    Number(error.status ?? error.statusCode) === 0
  );
}

const result = (error: ErrorLike | null | undefined): RemoteResult =>
  error ? { ok: false, network: isNetworkError(error), message: friendlyError(error) } : { ok: true };

/** Mensagens do banco em português (as nossas já vêm prontas). */
export function friendlyError(error: ErrorLike) {
  const message = error.message ?? "Erro desconhecido.";
  if (/row-level security|permission denied|42501/i.test(message) || error.code === "42501") {
    return /Somente|Só |Use o|Entre|Você/.test(message) ? message : "Você não tem permissão para esta alteração.";
  }
  if (/participants_trip_name_key/.test(message)) return "Já existe um participante com esse nome.";
  if (/foreign key/i.test(message)) return "Um registro ligado a este foi removido.";
  return message;
}

export function supabaseRemote(supabase: SupabaseClient): Remote {
  return {
    async upsert(table: Table, rows: Row[]) {
      try {
        const { error } = await supabase.from(table).upsert(rows, { onConflict: "id", defaultToNull: false });
        return result(error);
      } catch (error) {
        return result(error as ErrorLike);
      }
    },
    async upload(path: string, file: Blob, mimeType: string) {
      try {
        const { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, file, { contentType: mimeType, upsert: false });
        return result(error as ErrorLike | null);
      } catch (error) {
        return result(error as ErrorLike);
      }
    },
    async pull(since: string | null) {
      try {
        const { data, error } = await supabase.rpc("pull_changes", { p_since: since });
        if (error) return { ok: false, network: isNetworkError(error), message: friendlyError(error) };
        return { ok: true, data: data as PullResult };
      } catch (error) {
        return { ok: false, network: true, message: String((error as Error).message) };
      }
    },
  };
}
