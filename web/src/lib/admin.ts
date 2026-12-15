"use client";

// Painel do dono do sistema. Tudo passa por funções do banco que exigem o
// segundo fator (aal2) e registram cada acesso; ações que mexem em contas
// passam pela Edge Function "admin-suporte", que usa a chave de serviço.
import { getSupabase, friendlyError } from "./supabase.ts";
import { attachmentFromRow, expenseFromRow, participantFromRow, paymentFromRow, tripFromRow, type Row } from "./sync/rows.ts";
import type { Trip, TripRole } from "./types.ts";

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("A nuvem não está configurada nesta instalação.");
  return supabase;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!navigator.onLine) throw new Error("Sem internet.");
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(friendlyError(error));
  return data as T;
}

export interface WhoAmI {
  is_admin: boolean;
  aal: string;
}

export const whoAmI = () => rpc<WhoAmI>("admin_whoami");

export interface Overview {
  users: number;
  anonymous_users: number;
  banned_users: number;
  new_users_7d: number;
  active_users_7d: number;
  trips: number;
  trips_active_30d: number;
  participants: number;
  expenses: number;
  expenses_cents: number;
  payments: number;
  payments_pending: number;
  attachments: number;
  daily: { day: string; users: number; expenses: number }[];
}

export const overview = () => rpc<Overview>("admin_overview");

export interface AdminUser {
  id: string;
  email: string | null;
  is_anonymous: boolean;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  owned_trips: number;
  member_trips: number;
  is_platform_admin: boolean;
  total_count: number;
}

export const listUsers = (search: string, includeAnonymous: boolean, offset = 0) =>
  rpc<AdminUser[]>("admin_list_users", { p_search: search || null, p_include_anonymous: includeAnonymous, p_limit: 50, p_offset: offset });

export interface AdminTripRow {
  id: string;
  name: string;
  destination: string | null;
  owner_email: string | null;
  members: number;
  participants: number;
  expenses: number;
  total_cents: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  total_count: number;
}

export const listTrips = (search: string, offset = 0) =>
  rpc<AdminTripRow[]>("admin_list_trips", { p_search: search || null, p_limit: 50, p_offset: offset });

export interface AdminMember {
  user_id: string;
  role: TripRole;
  participant_id: string | null;
  email: string | null;
  is_anonymous: boolean;
  joined_at: string;
}

export interface AdminActivity {
  id: number;
  actor_id: string | null;
  action: string;
  summary: Record<string, unknown>;
  created_at: string;
}

export interface AdminTrip {
  trip: Trip;
  deletedAt: string | null;
  members: AdminMember[];
  activity: AdminActivity[];
  attachmentRows: Row[];
}

/** Viagem completa para suporte, só leitura (o banco registra o acesso). */
export async function tripDetail(tripId: string): Promise<AdminTrip> {
  const data = await rpc<{
    trip: Row;
    participants: Row[];
    expenses: Row[];
    payments: Row[];
    attachments: Row[];
    members: AdminMember[];
    activity: AdminActivity[];
  }>("admin_trip", { p_trip: tripId });
  const alive = (row: Row) => !row.deleted_at;
  const trip: Trip = {
    ...tripFromRow(data.trip),
    participants: data.participants.filter(alive).map(participantFromRow),
    expenses: data.expenses.filter(alive).map(expenseFromRow),
    payments: data.payments.filter(alive).map(paymentFromRow),
    attachments: data.attachments.filter(alive).map(attachmentFromRow),
  };
  return {
    trip,
    deletedAt: (data.trip.deleted_at as string | null) ?? null,
    members: data.members,
    activity: data.activity,
    attachmentRows: data.attachments,
  };
}

export interface AdminUserDetail {
  user: {
    id: string;
    email: string | null;
    is_anonymous: boolean;
    provider: string;
    created_at: string;
    last_sign_in_at: string | null;
    email_confirmed_at: string | null;
    banned_until: string | null;
  };
  trips: { trip_id: string; name: string; role: TripRole; participant_id: string | null; deleted_at: string | null }[];
}

export const userDetail = (userId: string) => rpc<AdminUserDetail>("admin_user", { p_user: userId });

export interface AuditEntry {
  id: number;
  admin_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export const auditLog = () => rpc<AuditEntry[]>("admin_audit_log", { p_limit: 200 });

export const participantLink = async (participantId: string, rotate = false) =>
  `${window.location.origin}/entrar/#${await rpc<string>("admin_participant_link", { p_participant: participantId, p_rotate: rotate })}`;

async function support<T>(body: Record<string, unknown>): Promise<T> {
  if (!navigator.onLine) throw new Error("Sem internet.");
  const { data, error } = await client().functions.invoke<T & { error?: string }>("admin-suporte", { body });
  if (error) {
    const context = (error as { context?: Response }).context;
    const detail = context ? await context.json().catch(() => null) : null;
    throw new Error(detail?.error ?? "Não consegui concluir a ação agora.");
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const banUser = (userId: string, ban: boolean) => support<{ ok: true }>({ action: ban ? "ban" : "unban", userId });
export const deleteUser = (userId: string) => support<{ ok: true; deletedTrips: string[] }>({ action: "delete", userId });
export const accessLink = (userId: string) => support<{ url: string }>({ action: "access_link", userId });
export const receiptUrl = (attachmentId: string) => support<{ url: string; mimeType: string }>({ action: "receipt_url", attachmentId });

export const ACTION_LABELS: Record<string, string> = {
  "trip.view": "Abriu a viagem",
  "user.view": "Abriu a conta",
  "attachment.view": "Abriu um comprovante",
  "participant.link_viewed": "Viu o link de um participante",
  "participant.link_rotated": "Gerou novo link de participante",
  "user.banned": "Bloqueou a conta",
  "user.unbanned": "Desbloqueou a conta",
  "user.delete_prepared": "Preparou a exclusão da conta",
  "user.deleted": "Excluiu a conta",
  "user.access_link": "Gerou link de acesso",
};
