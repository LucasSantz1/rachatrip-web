// Sincronização "local primeiro": toda alteração vale na hora no aparelho e
// entra numa fila. Com internet, a fila é enviada ao Supabase (na ordem em
// que as alterações aconteceram) e depois o app busca o que os outros
// mudaram desde a última vez. Sem internet, nada se perde: a fila espera.
import type { AppState, Trip, TripRole } from "../types.ts";
import {
  attachmentFromRow,
  attachmentToRow,
  expenseFromRow,
  expenseToRow,
  participantFromRow,
  participantToRow,
  paymentFromRow,
  paymentToRow,
  tripFromRow,
  tripToRow,
  type Row,
  type Table,
} from "./rows.ts";

export interface Mutation {
  /** `${tabela}:${id}` — uma alteração por registro; a mais nova substitui a anterior. */
  key: string;
  table: Table;
  tripId: string;
  row: Row;
  /** Anexo: arquivo a enviar ao Storage antes da linha. */
  upload?: { attachmentId: string; path: string; mimeType: string };
  /** Motivo, quando o servidor recusou a alteração. */
  error?: string;
}

export interface Membership {
  trip_id: string;
  role: TripRole;
  participant_id: string | null;
}

export interface PullResult {
  server_time: string;
  memberships: Membership[];
  trips: Row[];
  participants: Row[];
  expenses: Row[];
  payments: Row[];
  attachments: Row[];
}

export type RemoteResult = { ok: true } | { ok: false; network: boolean; message: string };

export interface Remote {
  upsert(table: Table, rows: Row[]): Promise<RemoteResult>;
  upload(path: string, file: Blob, mimeType: string): Promise<RemoteResult>;
  pull(since: string | null): Promise<{ ok: true; data: PullResult } | { ok: false; network: boolean; message: string }>;
}

const mutation = (table: Table, tripId: string, row: Row, extra?: Partial<Mutation>): Mutation => ({
  key: `${table}:${String(row.id)}`,
  table,
  tripId,
  row,
  ...extra,
});

const tripFields = (trip: Trip) =>
  JSON.stringify([trip.name, trip.destination, trip.startDate, trip.endDate, trip.budgetCents, trip.categoryBudgets ?? {}]);

const isAdmin = (trip: Trip) => trip.sync?.role === "owner" || trip.sync?.role === "admin";

/**
 * Compara o estado antes e depois de uma ação e gera as alterações a enviar.
 * As ações do app atualizam o estado sem mutar objetos, então um registro
 * com a mesma referência não mudou. Também carimba `createdBy` nos registros
 * novos com o usuário atual.
 */
export function diffForSync(
  previous: AppState | null,
  next: AppState,
  userId: string,
  now = new Date().toISOString(),
): { state: AppState; mutations: Mutation[] } {
  const mutations: Mutation[] = [];
  let changedState = false;
  const trips = next.trips.map((trip) => {
    if (!trip.sync) return trip;
    const before = previous?.trips.find((item) => item.id === trip.id);
    if (before === trip) return trip;
    let patched = trip;

    if ((!before || tripFields(before) !== tripFields(trip)) && isAdmin(trip)) {
      mutations.push(mutation("trips", trip.id, tripToRow(trip, now)));
    }

    const people = new Map((before?.participants ?? []).map((person) => [person.id, person]));
    trip.participants.forEach((person, index) => {
      if (people.get(person.id) !== person) {
        mutations.push(mutation("participants", trip.id, participantToRow(trip.id, person, index, now)));
      }
      people.delete(person.id);
    });
    for (const [, gone] of people) {
      mutations.push(mutation("participants", trip.id, { ...participantToRow(trip.id, gone, 0, now), deleted_at: now }));
    }

    const expenses = new Map((before?.expenses ?? []).map((expense) => [expense.id, expense]));
    const expenseList = trip.expenses.map((expense) => {
      const old = expenses.get(expense.id);
      expenses.delete(expense.id);
      if (old === expense) return expense;
      const stamped = old || expense.createdBy ? expense : { ...expense, createdBy: userId };
      mutations.push(mutation("expenses", trip.id, expenseToRow(trip.id, stamped, now)));
      return stamped;
    });
    for (const [, gone] of expenses) {
      mutations.push(mutation("expenses", trip.id, { ...expenseToRow(trip.id, gone, now), deleted_at: now }));
    }

    const payments = new Map((before?.payments ?? []).map((payment) => [payment.id, payment]));
    const paymentList = (trip.payments ?? []).map((payment) => {
      const old = payments.get(payment.id);
      payments.delete(payment.id);
      if (old === payment) return payment;
      const stamped = old || payment.createdBy ? payment : { ...payment, createdBy: userId };
      mutations.push(mutation("payments", trip.id, paymentToRow(trip.id, stamped, now)));
      return stamped;
    });
    for (const [, gone] of payments) {
      mutations.push(mutation("payments", trip.id, { ...paymentToRow(trip.id, gone, now), deleted_at: now }));
    }

    const attachments = new Map((before?.attachments ?? []).map((attachment) => [attachment.id, attachment]));
    const attachmentList = (trip.attachments ?? []).map((attachment) => {
      const old = attachments.get(attachment.id);
      attachments.delete(attachment.id);
      if (old === attachment) return attachment;
      const stamped = old || attachment.createdBy ? attachment : { ...attachment, createdBy: userId };
      mutations.push(
        mutation("attachments", trip.id, attachmentToRow(trip.id, stamped, now), {
          upload: stamped.pendingUpload
            ? { attachmentId: stamped.id, path: stamped.storagePath, mimeType: stamped.mimeType }
            : undefined,
        }),
      );
      return stamped;
    });
    for (const [, gone] of attachments) {
      mutations.push(mutation("attachments", trip.id, { ...attachmentToRow(trip.id, gone, now), deleted_at: now }));
    }

    const stampedSomething =
      expenseList.some((expense, index) => expense !== trip.expenses[index]) ||
      paymentList.some((payment, index) => payment !== (trip.payments ?? [])[index]) ||
      attachmentList.some((attachment, index) => attachment !== (trip.attachments ?? [])[index]);
    if (stampedSomething) {
      patched = { ...trip, expenses: expenseList, payments: paymentList, attachments: attachmentList };
      changedState = true;
    }
    return patched;
  });
  return { state: changedState ? { ...next, trips } : next, mutations };
}

/** Todos os registros de uma viagem, para o primeiro envio à nuvem. */
export function fullUpload(trip: Trip, userId: string, now = new Date().toISOString()): Mutation[] {
  const list: Mutation[] = [mutation("trips", trip.id, tripToRow({ ...trip, createdBy: userId }, now))];
  trip.participants.forEach((person, index) =>
    list.push(mutation("participants", trip.id, participantToRow(trip.id, { ...person, sortKey: person.sortKey ?? index }, index, now))),
  );
  for (const expense of trip.expenses) {
    list.push(mutation("expenses", trip.id, expenseToRow(trip.id, { ...expense, createdBy: userId }, now)));
  }
  for (const payment of trip.payments ?? []) {
    list.push(mutation("payments", trip.id, paymentToRow(trip.id, { ...payment, createdBy: userId }, now)));
  }
  for (const attachment of trip.attachments ?? []) {
    list.push(
      mutation("attachments", trip.id, attachmentToRow(trip.id, { ...attachment, createdBy: userId }, now), {
        upload: { attachmentId: attachment.id, path: attachment.storagePath, mimeType: attachment.mimeType },
      }),
    );
  }
  return list;
}

/** Junta alterações à fila; a versão nova de um registro fica no lugar da antiga. */
export function enqueue(queue: Mutation[], additions: Mutation[]): Mutation[] {
  const next = [...queue];
  for (const item of additions) {
    const index = next.findIndex((queued) => queued.key === item.key);
    if (index === -1) next.push(item);
    else next[index] = { ...item, upload: item.upload ?? next[index].upload };
  }
  return next;
}

function sortParticipants(trip: Trip): Trip {
  const indexed = trip.participants.map((person, index) => ({ person, index }));
  indexed.sort((left, right) => (left.person.sortKey ?? left.index) - (right.person.sortKey ?? right.index) || left.index - right.index);
  return { ...trip, participants: indexed.map((entry) => entry.person) };
}

/**
 * Aplica o que veio do servidor. Registros com alteração local ainda na
 * fila ficam como estão (a versão local será enviada e vale a mais nova).
 * Viagens da nuvem em que o usuário não está mais são removidas.
 */
export function applyPull(
  state: AppState,
  pull: PullResult,
  pending: ReadonlySet<string>,
): { state: AppState; removed: Trip[] } {
  const memberships = new Map(pull.memberships.map((membership) => [membership.trip_id, membership]));
  const removed = state.trips.filter((trip) => trip.sync && !memberships.has(trip.id));
  let trips = state.trips.filter((trip) => !trip.sync || memberships.has(trip.id));
  const byId = new Map(trips.map((trip) => [trip.id, trip]));

  for (const row of pull.trips) {
    const id = String(row.id);
    if (pending.has(`trips:${id}`)) continue;
    byId.set(id, tripFromRow(row, byId.get(id)));
  }

  type Keyed = { id: string };
  const merge = <T extends Keyed>(
    table: Table,
    rows: Row[],
    get: (trip: Trip) => T[],
    set: (trip: Trip, items: T[]) => Trip,
    convert: (row: Row) => T,
  ) => {
    for (const row of rows) {
      const tripId = String(row.trip_id);
      const trip = byId.get(tripId);
      const id = String(row.id);
      if (!trip || pending.has(`${table}:${id}`)) continue;
      const items = get(trip);
      const without = items.filter((item) => item.id !== id);
      if (row.deleted_at) {
        if (without.length !== items.length) byId.set(tripId, set(trip, without));
        continue;
      }
      const converted = convert(row);
      const index = items.findIndex((item) => item.id === id);
      byId.set(tripId, set(trip, index === -1 ? [...items, converted] : items.map((item, position) => (position === index ? converted : item))));
    }
  };

  merge("participants", pull.participants, (trip) => trip.participants, (trip, items) => ({ ...trip, participants: items }), participantFromRow);
  merge("expenses", pull.expenses, (trip) => trip.expenses, (trip, items) => ({ ...trip, expenses: items }), expenseFromRow);
  merge("payments", pull.payments, (trip) => trip.payments ?? [], (trip, items) => ({ ...trip, payments: items }), paymentFromRow);
  merge("attachments", pull.attachments, (trip) => trip.attachments ?? [], (trip, items) => ({ ...trip, attachments: items }), attachmentFromRow);

  for (const [id, membership] of memberships) {
    const trip = byId.get(id);
    if (!trip) continue;
    byId.set(id, sortParticipants({ ...trip, sync: { role: membership.role, myParticipantId: membership.participant_id ?? undefined } }));
  }

  const order = [...trips.map((trip) => trip.id), ...[...byId.keys()].filter((id) => !trips.some((trip) => trip.id === id))];
  trips = order.map((id) => byId.get(id)!).filter(Boolean);
  const activeId = trips.some((trip) => trip.id === state.activeId) ? state.activeId : trips[0]?.id ?? state.activeId;
  return { state: { activeId, trips }, removed };
}

export interface PushOutcome {
  remaining: Mutation[];
  rejected: Mutation[];
  offline: boolean;
}

/**
 * Envia a fila em ordem, agrupando registros seguidos da mesma tabela.
 * Erro de rede: para e mantém o resto na fila. Recusa do servidor: tenta
 * cada registro do grupo sozinho e separa só os recusados.
 */
export async function push(
  queue: Mutation[],
  remote: Remote,
  readFile: (attachmentId: string) => Promise<Blob | undefined>,
): Promise<PushOutcome> {
  const rejected: Mutation[] = [];
  let index = 0;
  while (index < queue.length) {
    const first = queue[index];
    if (first.upload && !first.row.deleted_at) {
      const file = await readFile(first.upload.attachmentId);
      if (file) {
        const sent = await remote.upload(first.upload.path, file, first.upload.mimeType);
        if (!sent.ok) {
          if (sent.network) return { remaining: queue.slice(index), rejected, offline: true };
          if (!/exist|duplicate/i.test(sent.message)) {
            rejected.push({ ...first, error: sent.message });
            index++;
            continue;
          }
        }
      }
      const saved = await remote.upsert(first.table, [first.row]);
      if (!saved.ok && saved.network) return { remaining: queue.slice(index), rejected, offline: true };
      if (!saved.ok) rejected.push({ ...first, error: saved.message });
      index++;
      continue;
    }

    let end = index + 1;
    while (end < queue.length && queue[end].table === first.table && !(queue[end].upload && !queue[end].row.deleted_at) && end - index < 200) end++;
    const batch = queue.slice(index, end);
    const result = await remote.upsert(first.table, batch.map((item) => item.row));
    if (!result.ok && result.network) return { remaining: queue.slice(index), rejected, offline: true };
    if (!result.ok) {
      for (const item of batch) {
        const single = batch.length === 1 ? result : await remote.upsert(item.table, [item.row]);
        if (!single.ok && single.network) return { remaining: queue.slice(queue.indexOf(item)), rejected, offline: true };
        if (!single.ok) rejected.push({ ...item, error: single.message });
      }
    }
    index = end;
  }
  return { remaining: [], rejected, offline: false };
}

/** Margem para alterações que chegaram ao servidor durante a última busca. */
export const PULL_OVERLAP_MS = 30_000;

export function nextCursor(serverTime: string) {
  return new Date(new Date(serverTime).getTime() - PULL_OVERLAP_MS).toISOString();
}
