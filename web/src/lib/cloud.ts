"use client";

// Conta, compartilhamento e sincronização com o Supabase.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { readFile } from "./files.ts";
import { initialState } from "./storage.ts";
import { cloudEnabled, friendlyError, getSupabase, isNetworkError, supabaseRemote } from "./supabase.ts";
import { applyPull, diffForSync, enqueue, fullUpload, nextCursor, push, type Mutation } from "./sync/engine.ts";
import { isUuid } from "./sync/rows.ts";
import { commit, getState, setCommitInterceptor } from "./trip-store.ts";
import type { AppState, Trip, TripRole } from "./types.ts";

export interface CloudUser {
  id: string;
  email?: string;
  isAnonymous: boolean;
}

export interface CloudStatus {
  enabled: boolean;
  authReady: boolean;
  user: CloudUser | null;
  phase: "idle" | "syncing" | "offline" | "error";
  pending: number;
  rejected: Mutation[];
  lastSyncedAt?: string;
  message?: string;
}

const KEYS = {
  queue: "rachatrip.outbox.v1",
  rejected: "rachatrip.rejected.v1",
  cursor: "rachatrip.cursor.v1",
  user: "rachatrip.cloud-user.v1",
  /** Links guardados pela versão sem conta; agora só é apagado. */
  links: "rachatrip.links.v1",
  /** Mesma chave do storageKey em supabase.ts. */
  auth: "rachatrip.auth",
  /** Link aberto antes de ter conta: abre sozinho depois do login. */
  invite: "rachatrip.pending-invite.v1",
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Armazenamento bloqueado: a fila continua só na memória desta aba.
  }
}

const serverStatus: CloudStatus = { enabled: cloudEnabled, authReady: false, user: null, phase: "idle", pending: 0, rejected: [] };
let status: CloudStatus = serverStatus;
let queue: Mutation[] = [];
const listeners = new Set<() => void>();

function setStatus(patch: Partial<CloudStatus>) {
  status = { ...status, ...patch, pending: queue.length };
  for (const listener of listeners) listener();
}

export function useCloud(): CloudStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
    () => serverStatus,
  );
}

const saveQueue = () => {
  write(KEYS.queue, queue);
  setStatus({});
};

// ---------------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------------

let started = false;
let interval: ReturnType<typeof setInterval> | undefined;

export function startCloud() {
  if (started || typeof window === "undefined") return;
  started = true;
  queue = read<Mutation[]>(KEYS.queue, []);
  setStatus({ rejected: read<Mutation[]>(KEYS.rejected, []) });

  setCommitInterceptor((previous, next) => {
    const user = status.user;
    if (!user || !next.trips.some((trip) => trip.sync)) return next;
    const diff = diffForSync(previous, next, user.id);
    if (diff.mutations.length) {
      queue = enqueue(queue, diff.mutations);
      saveQueue();
      scheduleSync();
    }
    return diff.state;
  });

  const supabase = getSupabase();
  if (!supabase) {
    setStatus({ authReady: true });
    return;
  }
  supabase.auth.getSession().then(({ data, error }) => {
    // Sem internet, um token vencido não renova e o Supabase devolve a sessão
    // vazia, mas ela continua guardada no aparelho. A pessoa segue conectada
    // (e as viagens e a fila ficam) até a rede voltar e o token renovar.
    if (!data.session && error && isNetworkError(error)) return handleUser(storedUser());
    return handleUser(data.session?.user ?? null);
  });
  supabase.auth.onAuthStateChange((event, session) => {
    // A primeira leitura vem do getSession acima, que sabe lidar com a falta de rede.
    if (event === "INITIAL_SESSION") return;
    // Evita chamar o Supabase dentro do próprio callback de autenticação.
    setTimeout(() => handleUser(session?.user ?? null), 0);
  });

  window.addEventListener("online", () => syncNow());
  window.addEventListener("offline", () => setStatus({ phase: "offline" }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncNow();
  });
  interval = setInterval(() => {
    if (document.visibilityState === "visible") syncNow();
  }, 60_000);
}

/** Usuário da sessão guardada pelo Supabase neste aparelho (chave "rachatrip.auth"). */
function storedUser() {
  const session = read<{ user?: { id?: string; email?: string; is_anonymous?: boolean } } | null>(KEYS.auth, null);
  return session?.user?.id ? (session.user as { id: string; email?: string; is_anonymous?: boolean }) : null;
}

export function stopCloudForTests() {
  clearInterval(interval);
}

async function handleUser(raw: { id: string; email?: string; is_anonymous?: boolean } | null) {
  const user: CloudUser | null = raw ? { id: raw.id, email: raw.email || undefined, isAnonymous: Boolean(raw.is_anonymous) } : null;
  const previousId = read<string | null>(KEYS.user, null);
  if (status.authReady && user?.id === status.user?.id && user?.email === status.user?.email) return;

  if ((user?.id ?? null) !== previousId) {
    if (previousId) {
      // Outra conta ou saída: as viagens da nuvem da conta anterior saem deste aparelho.
      const state = getState();
      const trips = state.trips.filter((trip) => !trip.sync);
      commit(withFallback({ activeId: state.activeId, trips }), { fromServer: true });
      queue = [];
      write(KEYS.cursor, null);
      write(KEYS.rejected, []);
      setStatus({ rejected: [] });
      saveQueue();
    }
    // Com conta, quem entrou por um link continua na viagem pelo servidor:
    // nenhum link fica guardado no aparelho para outra conta reaproveitar.
    write(KEYS.links, null);
    write(KEYS.user, user?.id ?? null);
  }
  setStatus({ user, authReady: true });
  if (!user) return;
  await syncNow({ full: user.id !== previousId });
}

function withFallback(state: AppState): AppState {
  if (state.trips.length) {
    return state.trips.some((trip) => trip.id === state.activeId) ? state : { ...state, activeId: state.trips[0].id };
  }
  return initialState();
}

// ---------------------------------------------------------------------------
// Sincronização
// ---------------------------------------------------------------------------

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function scheduleSync() {
  clearTimeout(timer);
  timer = setTimeout(() => syncNow(), 700);
}

export async function syncNow({ full = false } = {}): Promise<boolean> {
  const supabase = getSupabase();
  const user = status.user;
  if (!supabase || !user) return false;
  if (running) {
    again = true;
    return false;
  }
  if (!navigator.onLine) {
    setStatus({ phase: "offline" });
    return false;
  }
  running = true;
  setStatus({ phase: "syncing", message: undefined });
  try {
    const remote = supabaseRemote(supabase);
    const outcome = await push(queue, remote, readFile);
    queue = outcome.remaining;
    saveQueue();
    if (outcome.rejected.length) {
      const rejected = [...status.rejected.filter((item) => !outcome.rejected.some((next) => next.key === item.key)), ...outcome.rejected];
      write(KEYS.rejected, rejected);
      setStatus({ rejected });
      toast.error(
        outcome.rejected.length === 1
          ? `Uma alteração não foi aceita: ${outcome.rejected[0].error}`
          : `${outcome.rejected.length} alterações não foram aceitas pelo servidor.`,
      );
    }
    if (outcome.offline) {
      setStatus({ phase: "offline" });
      return false;
    }
    const cursor = read<string | null>(KEYS.cursor, null);
    const pulled = await remote.pull(full || outcome.rejected.length || !cursor ? null : cursor);
    if (!pulled.ok) {
      setStatus({ phase: pulled.network ? "offline" : "error", message: pulled.message });
      return false;
    }
    const pending = new Set(queue.map((item) => item.key));
    const { state, removed } = applyPull(getState(), pulled.data, pending);
    commit(withFallback(state), { fromServer: true });
    write(KEYS.cursor, nextCursor(pulled.data.server_time));
    for (const trip of removed) toast(`Você não tem mais acesso a “${trip.name}”.`);
    setStatus({ phase: "idle", lastSyncedAt: new Date().toISOString() });
    return true;
  } catch (error) {
    setStatus({ phase: "error", message: String((error as Error).message) });
    return false;
  } finally {
    running = false;
    if (again) {
      again = false;
      scheduleSync();
    }
  }
}

export function discardRejected(key?: string) {
  const rejected = key ? status.rejected.filter((item) => item.key !== key) : [];
  write(KEYS.rejected, rejected);
  setStatus({ rejected });
  void syncNow({ full: true });
}

// ---------------------------------------------------------------------------
// Conta
// ---------------------------------------------------------------------------

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("A nuvem não está configurada neste app.");
  return supabase;
}

export async function signOut() {
  await requireSupabase().auth.signOut();
}

// ---------------------------------------------------------------------------
// Links e convites
// ---------------------------------------------------------------------------

/** Guarda o link enquanto a pessoa cria a conta (o e-mail de confirmação pode abrir em outra aba). */
export function rememberPendingInvite(code: string) {
  write(KEYS.invite, { code, at: Date.now() });
}

export function forgetPendingInvite() {
  write(KEYS.invite, null);
}

/** Link guardado nas últimas 24 horas, se houver. */
export function pendingInvite(): string | null {
  const saved = read<{ code?: string; at?: number } | null>(KEYS.invite, null);
  if (!saved?.code || !saved.at || Date.now() - saved.at > 24 * 60 * 60 * 1000) return null;
  return saved.code;
}

export function linkUrl(code: string) {
  return `${window.location.origin}/entrar/#${code}`;
}

/** Entra numa viagem com o código do link (p.… participante, a.… administrador). Exige conta. */
export async function joinWithCode(code: string): Promise<{ tripId: string; role: TripRole }> {
  const supabase = requireSupabase();
  if (!navigator.onLine) throw new Error("Conecte-se à internet para entrar na viagem pela primeira vez.");
  if (!status.user || status.user.isAnonymous) throw new Error("Entre na sua conta para abrir o link.");
  const { data, error } = await supabase.rpc("claim_link", { p_code: code });
  if (error) throw new Error(friendlyError(error));
  const claim = (data as { trip_id: string; role: TripRole }[] | null)?.[0];
  if (!claim) throw new Error("Este link não vale mais. Peça um novo a quem organizou a viagem.");
  forgetPendingInvite();
  await syncNow({ full: true });
  const state = getState();
  commit({ ...state, activeId: claim.trip_id }, { fromServer: true });
  return { tripId: claim.trip_id, role: claim.role };
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  if (!navigator.onLine) throw new Error("Conecte-se à internet para fazer isso.");
  const { data, error } = await requireSupabase().rpc(name, args);
  if (error) throw new Error(isNetworkError(error) ? "Sem conexão com o servidor. Tente de novo." : friendlyError(error));
  return data as T;
}

export const participantLink = async (participantId: string) =>
  linkUrl(await rpc<string>("participant_link_code", { p_participant: participantId }));
export const rotateParticipantLink = async (participantId: string) =>
  linkUrl(await rpc<string>("rotate_participant_link", { p_participant: participantId }));
export const adminInviteLink = async (tripId: string) => linkUrl(await rpc<string>("admin_invite_code", { p_trip: tripId }));
export const rotateAdminInvite = async (tripId: string) => linkUrl(await rpc<string>("rotate_admin_invite", { p_trip: tripId }));

export interface Member {
  user_id: string;
  role: TripRole;
  participant_id: string | null;
  email: string | null;
  is_anonymous: boolean;
  joined_at: string;
}
export const listMembers = (tripId: string) => rpc<Member[]>("list_members", { p_trip: tripId });
export const setMemberRole = (tripId: string, userId: string, role: TripRole) =>
  rpc<void>("set_member_role", { p_trip: tripId, p_user: userId, p_role: role });
export async function removeMember(tripId: string, userId: string) {
  await rpc<void>("remove_member", { p_trip: tripId, p_user: userId });
  await syncNow({ full: true });
}
export async function setMyParticipant(tripId: string, participantId: string | null) {
  await rpc<void>("set_my_participant", { p_trip: tripId, p_participant: participantId });
  await syncNow({ full: true });
}
export async function confirmPaymentOnline(paymentId: string) {
  await rpc<void>("confirm_payment", { p_payment: paymentId });
  await syncNow();
}

export interface ActivityEntry {
  id: number;
  actor_id: string | null;
  action: string;
  entity_id: string | null;
  summary: Record<string, unknown>;
  created_at: string;
}

export async function fetchActivity(tripId: string): Promise<ActivityEntry[]> {
  if (!navigator.onLine) throw new Error("O histórico precisa de internet.");
  const { data, error } = await requireSupabase()
    .from("activity")
    .select("id, actor_id, action, entity_id, summary, created_at")
    .eq("trip_id", tripId)
    .order("id", { ascending: false })
    .limit(80);
  if (error) throw new Error(friendlyError(error));
  return data as ActivityEntry[];
}

export async function signedFileUrl(path: string): Promise<string> {
  const { data, error } = await requireSupabase().storage.from("receipts").createSignedUrl(path, 3600);
  if (error || !data) throw new Error("Não foi possível abrir o comprovante.");
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Compartilhar uma viagem local
// ---------------------------------------------------------------------------

/** Troca ids que não são UUID (viagens antigas) por UUIDs, mantendo as referências. */
export function withUuids(trip: Trip): Trip {
  const ids = new Map<string, string>();
  const fix = (id: string) => {
    if (isUuid(id)) return id;
    if (!ids.has(id)) ids.set(id, crypto.randomUUID());
    return ids.get(id)!;
  };
  return {
    ...trip,
    id: fix(trip.id),
    participants: trip.participants.map((person, index) => ({ ...person, id: fix(person.id), sortKey: person.sortKey ?? index })),
    expenses: trip.expenses.map((expense) => ({
      ...expense,
      id: fix(expense.id),
      payerId: fix(expense.payerId),
      participantIds: expense.participantIds.map(fix),
    })),
    payments: trip.payments?.map((payment) => ({ ...payment, id: fix(payment.id), fromId: fix(payment.fromId), toId: fix(payment.toId) })),
    attachments: trip.attachments?.map((attachment) => ({
      ...attachment,
      expenseId: attachment.expenseId && fix(attachment.expenseId),
      paymentId: attachment.paymentId && fix(attachment.paymentId),
    })),
  };
}

export async function shareTrip(tripId: string): Promise<string> {
  const user = status.user;
  if (!user || user.isAnonymous) throw new Error("Entre com seu e-mail para compartilhar a viagem.");
  const state = getState();
  const local = state.trips.find((trip) => trip.id === tripId);
  if (!local) throw new Error("Viagem não encontrada.");
  if (local.demo) throw new Error("A viagem demonstrativa fica só neste aparelho. Crie uma viagem sua para compartilhar.");
  if (local.sync) return local.id;
  const shared: Trip = { ...withUuids(local), sync: { role: "owner" }, createdBy: user.id };
  shared.attachments = shared.attachments?.map((attachment) => ({
    ...attachment,
    storagePath: `${shared.id}/${attachment.storagePath.split("/").pop()}`,
    pendingUpload: true,
  }));
  commit(
    {
      activeId: state.activeId === tripId ? shared.id : state.activeId,
      trips: state.trips.map((trip) => (trip.id === tripId ? shared : trip)),
    },
    { fromServer: true },
  );
  queue = enqueue(queue, fullUpload(shared, user.id));
  saveQueue();
  await syncNow();
  return shared.id;
}

// ---------------------------------------------------------------------------
// Permissões na interface (o banco confere de novo)
// ---------------------------------------------------------------------------

export const isTripAdmin = (trip: Trip) => !trip.sync || trip.sync.role === "owner" || trip.sync.role === "admin";

export const canEditRecord = (trip: Trip, record: { createdBy?: string }, userId?: string) =>
  isTripAdmin(trip) || (Boolean(userId) && record.createdBy === userId);
