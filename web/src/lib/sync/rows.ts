// Conversão entre o formato local (viagem com listas aninhadas) e as linhas
// das tabelas do Supabase.
import type { Attachment, CategoryKey, Expense, Participant, Payment, Trip } from "../types.ts";
import type { SplitMode } from "../finance.ts";

export type Table = "trips" | "participants" | "expenses" | "payments" | "attachments";
export type Row = Record<string, unknown>;

/** Ordem de envio: quem é referenciado vai antes de quem referencia. */
export const tableOrder: Table[] = ["trips", "participants", "expenses", "payments", "attachments"];

const iso = (value?: string) => value ?? new Date().toISOString();
const orNull = <T>(value: T | undefined) => (value === undefined || value === "" ? null : value);

export function tripToRow(trip: Trip, editedAt?: string): Row {
  return {
    id: trip.id,
    name: trip.name,
    destination: orNull(trip.destination),
    start_date: orNull(trip.startDate),
    end_date: orNull(trip.endDate),
    budget_cents: orNull(trip.budgetCents),
    category_budgets: trip.categoryBudgets ?? {},
    created_by: trip.createdBy,
    edited_at: iso(editedAt ?? trip.editedAt),
    deleted_at: null,
  };
}

export function participantToRow(tripId: string, person: Participant, index: number, editedAt?: string): Row {
  return {
    id: person.id,
    trip_id: tripId,
    name: person.name,
    color: person.color,
    kind: person.kind ?? "person",
    // Vazio apaga; o banco criptografa e nunca guarda o texto.
    pix_key: person.pixKey ?? "",
    phone: person.phone ?? "",
    sort_key: person.sortKey ?? index,
    edited_at: iso(editedAt ?? person.editedAt),
    deleted_at: null,
  };
}

export function expenseToRow(tripId: string, expense: Expense, editedAt?: string): Row {
  const foreign = expense.currency && expense.currency !== "BRL";
  return {
    id: expense.id,
    trip_id: tripId,
    description: expense.description,
    cents: expense.cents,
    category: expense.category,
    date: expense.date,
    payer_id: expense.payerId,
    participant_ids: expense.participantIds,
    split_mode: expense.splitMode ?? "equal",
    split_values: expense.splitMode && expense.splitMode !== "equal" ? expense.splitValues ?? null : null,
    currency: foreign ? expense.currency : "BRL",
    original_amount: foreign ? expense.originalAmount ?? null : null,
    rate: foreign ? expense.rate ?? null : null,
    created_by: expense.createdBy,
    edited_at: iso(editedAt ?? expense.editedAt),
    deleted_at: null,
  };
}

export function paymentToRow(tripId: string, payment: Payment, editedAt?: string): Row {
  return {
    id: payment.id,
    trip_id: tripId,
    from_id: payment.fromId,
    to_id: payment.toId,
    cents: payment.cents,
    date: payment.date,
    note: orNull(payment.note),
    status: payment.status,
    created_by: payment.createdBy,
    edited_at: iso(editedAt ?? payment.editedAt),
    deleted_at: null,
  };
}

export function attachmentToRow(tripId: string, attachment: Attachment, editedAt?: string): Row {
  return {
    id: attachment.id,
    trip_id: tripId,
    expense_id: orNull(attachment.expenseId),
    payment_id: orNull(attachment.paymentId),
    storage_path: attachment.storagePath,
    mime_type: attachment.mimeType,
    size_bytes: attachment.sizeBytes,
    created_by: attachment.createdBy,
    edited_at: iso(editedAt ?? attachment.editedAt),
    deleted_at: null,
  };
}

const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);
const num = (value: unknown) => (value === null || value === undefined ? undefined : Number(value));

export function tripFromRow(row: Row, previous?: Trip): Trip {
  return {
    ...(previous ?? { participants: [], expenses: [], payments: [], attachments: [] }),
    id: String(row.id),
    name: String(row.name),
    destination: str(row.destination),
    startDate: str(row.start_date),
    endDate: str(row.end_date),
    budgetCents: num(row.budget_cents),
    categoryBudgets: (row.category_budgets as Trip["categoryBudgets"]) ?? {},
    createdBy: str(row.created_by),
    editedAt: str(row.edited_at),
    demo: undefined,
  };
}

export function participantFromRow(row: Row): Participant {
  return {
    id: String(row.id),
    name: String(row.name),
    color: Number(row.color ?? 0),
    kind: row.kind === "fund" ? "fund" : "person",
    pixKey: str(row.pix_key),
    phone: str(row.phone),
    sortKey: num(row.sort_key),
    editedAt: str(row.edited_at),
  };
}

export function expenseFromRow(row: Row): Expense {
  const currency = str(row.currency)?.trim();
  return {
    id: String(row.id),
    description: String(row.description),
    cents: Number(row.cents),
    category: row.category as CategoryKey,
    date: String(row.date),
    payerId: String(row.payer_id),
    participantIds: (row.participant_ids as string[]) ?? [],
    splitMode: (str(row.split_mode) as SplitMode | undefined) ?? "equal",
    splitValues: Array.isArray(row.split_values) ? (row.split_values as unknown[]).map(Number) : undefined,
    currency: currency && currency !== "BRL" ? currency : undefined,
    originalAmount: num(row.original_amount),
    rate: row.rate === null || row.rate === undefined ? undefined : String(row.rate).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""),
    createdBy: str(row.created_by),
    editedAt: str(row.edited_at),
  };
}

export function paymentFromRow(row: Row): Payment {
  return {
    id: String(row.id),
    fromId: String(row.from_id),
    toId: String(row.to_id),
    cents: Number(row.cents),
    date: String(row.date),
    note: str(row.note),
    status: row.status === "confirmed" ? "confirmed" : "pending",
    createdBy: str(row.created_by),
    confirmedBy: str(row.confirmed_by),
    editedAt: str(row.edited_at),
  };
}

export function attachmentFromRow(row: Row): Attachment {
  return {
    id: String(row.id),
    expenseId: str(row.expense_id),
    paymentId: str(row.payment_id),
    storagePath: String(row.storage_path),
    mimeType: String(row.mime_type),
    sizeBytes: Number(row.size_bytes),
    createdBy: str(row.created_by),
    editedAt: str(row.edited_at),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);
