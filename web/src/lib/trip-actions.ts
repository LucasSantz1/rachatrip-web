// Alterações no estado como funções puras: recebem o estado atual e
// devolvem o próximo, ou uma mensagem de erro para o formulário.
import { convertToCents, normalizeRate, parseForeignAmount } from "./currency.ts";
import { computeShares, MAX_EXPENSE_CENTS, parseAmount, type SplitMode } from "./finance.ts";
import { categories } from "./demo.ts";
import { normalizePixKey } from "./pix.ts";
import type { AppState, Attachment, CategoryKey, Expense, Participant, Payment, Trip } from "./types.ts";

export type Result = { state: AppState; error?: undefined } | { error: string; state?: undefined };

/** UUID v4. Usa crypto.randomUUID quando existe (só em HTTPS ou localhost). */
export function newId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const activeTrip = (state: AppState) =>
  state.trips.find((item) => item.id === state.activeId) ?? state.trips[0];

function replaceActive(state: AppState, change: (item: Trip) => Trip): AppState {
  const current = activeTrip(state);
  return { ...state, trips: state.trips.map((item) => (item.id === current.id ? change(item) : item)) };
}

export function selectTrip(state: AppState, id: string): AppState {
  return state.trips.some((item) => item.id === id) ? { ...state, activeId: id } : state;
}

/** Pessoas (sem a caixinha), na ordem da viagem. */
export const peopleOf = (trip: Trip) => trip.participants.filter((person) => person.kind !== "fund");
export const fundOf = (trip: Trip) => trip.participants.find((person) => person.kind === "fund");

// ---------------------------------------------------------------------------
// Viagem
// ---------------------------------------------------------------------------

export interface TripInput {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  /** Orçamento total em reais, como digitado. Vazio = sem orçamento. */
  budget?: string;
  /** Orçamento por categoria, como digitado. Campos vazios ficam sem limite. */
  categoryBudgets?: Partial<Record<CategoryKey, string>>;
}

function validateTrip(
  input: TripInput,
): string | Pick<Trip, "name" | "destination" | "startDate" | "endDate" | "budgetCents" | "categoryBudgets"> {
  const name = input.name.trim();
  const destination = input.destination.trim();
  if (!name) return "Informe o nome da viagem.";
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    return "A data final deve ser igual ou posterior à data inicial.";
  }
  let budgetCents: number | undefined;
  if (input.budget?.trim()) {
    const parsed = parseAmount(input.budget);
    if (parsed === null) return "Informe um orçamento válido, como 3.000,00.";
    budgetCents = parsed;
  }
  const categoryBudgets: Partial<Record<CategoryKey, number>> = {};
  for (const [key, raw] of Object.entries(input.categoryBudgets ?? {}) as [CategoryKey, string][]) {
    if (!raw?.trim()) continue;
    const parsed = parseAmount(raw);
    if (parsed === null) return `Informe um orçamento válido para ${categories[key]?.label ?? key}.`;
    categoryBudgets[key] = parsed;
  }
  return { name, destination, startDate: input.startDate, endDate: input.endDate, budgetCents, categoryBudgets };
}

export function createTrip(state: AppState, input: TripInput): Result {
  const clean = validateTrip(input);
  if (typeof clean === "string") return { error: clean };
  const item: Trip = { id: newId(), ...clean, participants: [], expenses: [], payments: [], attachments: [] };
  return { state: { activeId: item.id, trips: [...state.trips, item] } };
}

export function updateTrip(state: AppState, input: TripInput): Result {
  const clean = validateTrip(input);
  if (typeof clean === "string") return { error: clean };
  return { state: replaceActive(state, (item) => ({ ...item, ...clean })) };
}

// ---------------------------------------------------------------------------
// Participantes e caixinha
// ---------------------------------------------------------------------------

export function personIsUsed(item: Trip, personId: string) {
  return (
    item.expenses.some((expense) => expense.payerId === personId || expense.participantIds.includes(personId)) ||
    (item.payments ?? []).some((payment) => payment.fromId === personId || payment.toId === personId)
  );
}

export function savePerson(state: AppState, rawName: string, personId?: string): Result & { id?: string } {
  const name = rawName.trim();
  if (!name) return { error: "Informe o nome do participante." };
  const item = activeTrip(state);
  const duplicate = item.participants.some(
    (person) => person.id !== personId && person.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"),
  );
  if (duplicate) return { error: "Já existe um participante com esse nome." };
  if (personId) {
    if (!item.participants.some((person) => person.id === personId)) {
      return { error: "Este participante foi removido. Feche a edição e tente novamente." };
    }
    return {
      state: replaceActive(state, (trip) => ({
        ...trip,
        participants: trip.participants.map((person) => (person.id === personId ? { ...person, name } : person)),
      })),
    };
  }
  const people = peopleOf(item);
  const person: Participant = { id: newId(), name, color: people.length % 6, kind: "person", sortKey: Date.now() };
  return {
    id: person.id,
    state: replaceActive(state, (trip) => ({ ...trip, participants: [...trip.participants, person] })),
  };
}

export function setPixKey(state: AppState, personId: string, raw: string): Result {
  const key = raw.trim();
  if (key && !normalizePixKey(key)) return { error: "Chave Pix não reconhecida. Use CPF, celular, e-mail ou chave aleatória." };
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      participants: trip.participants.map((person) =>
        person.id === personId ? { ...person, pixKey: key ? normalizePixKey(key)!.key : undefined } : person,
      ),
    })),
  };
}

/** Celular com DDD (só dígitos). Aceita "(18) 99999-1234" ou "+55 18 99999-1234". */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  return /^[1-9]{2}9?\d{8}$/.test(digits) ? digits : null;
}

export function setPhone(state: AppState, personId: string, raw: string): Result {
  const value = raw.trim();
  const phone = value ? normalizePhone(value) : "";
  if (phone === null) return { error: "Celular não reconhecido. Use DDD + número, por exemplo (18) 99999-1234." };
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      participants: trip.participants.map((person) => (person.id === personId ? { ...person, phone: phone || undefined } : person)),
    })),
  };
}

export function deletePerson(state: AppState, personId: string): Result {
  if (personIsUsed(activeTrip(state), personId)) {
    return { error: "Este participante aparece em uma despesa ou pagamento e não pode ser excluído." };
  }
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      participants: trip.participants.filter((person) => person.id !== personId),
    })),
  };
}

/** Cria a caixinha da viagem: um "participante" que recebe depósitos e paga despesas. */
export function createFund(state: AppState): Result & { id?: string } {
  const item = activeTrip(state);
  const existing = fundOf(item);
  if (existing) return { state, id: existing.id };
  const fund: Participant = { id: newId(), name: "Caixinha", color: 5, kind: "fund", sortKey: Date.now() };
  return { id: fund.id, state: replaceActive(state, (trip) => ({ ...trip, participants: [...trip.participants, fund] })) };
}

// ---------------------------------------------------------------------------
// Despesas
// ---------------------------------------------------------------------------

export interface ExpenseInput {
  description: string;
  /** Valor na moeda escolhida, como digitado. */
  amount: string;
  date: string;
  dateValid: boolean;
  category: CategoryKey;
  payerId: string;
  participantIds: string[];
  /** Moeda (ISO). Ausente = real. */
  currency?: string;
  /** Reais por 1 unidade da moeda, quando não for real. */
  rate?: string;
  splitMode?: SplitMode;
  /** Valor digitado por pessoa (reais, percentual ou peso), conforme o modo. */
  splitInputs?: Record<string, string>;
}

const percentToBasisPoints = (value: string) => {
  const input = value.trim().replace(",", ".");
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(input)) return null;
  return Math.round(Number(input) * 100);
};

export function saveExpense(state: AppState, input: ExpenseInput, total: number, expenseId?: string): Result & { id?: string } {
  const item = activeTrip(state);
  const description = input.description.trim();
  const currency = input.currency && input.currency !== "BRL" ? input.currency : undefined;
  let cents: number | null;
  let originalAmount: number | undefined;
  let rate: string | undefined;
  if (currency) {
    originalAmount = parseForeignAmount(input.amount, currency) ?? undefined;
    rate = normalizeRate(input.rate ?? "") ?? undefined;
    if (!originalAmount) return { error: "Informe um valor válido na moeda escolhida." };
    if (!rate) return { error: "Informe a cotação: quantos reais vale 1 unidade da moeda." };
    cents = convertToCents(originalAmount, currency, rate);
    if (cents <= 0 || cents > MAX_EXPENSE_CENTS) cents = null;
  } else {
    cents = parseAmount(input.amount);
  }
  const personIds = new Set(item.participants.map((person) => person.id));
  if (!description) return { error: "Informe a descrição da despesa." };
  if (cents === null) return { error: "Informe um valor válido acima de R$ 0,00, com até duas casas decimais." };
  if (!input.date || !input.dateValid) return { error: "Informe uma data válida." };
  if (!input.participantIds.length) return { error: "Selecione pelo menos uma pessoa para o rateio." };
  if (!personIds.has(input.payerId) || input.participantIds.some((personId) => !personIds.has(personId))) {
    return { error: "A lista de participantes mudou. Feche a edição e tente novamente." };
  }
  const previous = expenseId ? item.expenses.find((expense) => expense.id === expenseId) : undefined;
  if (expenseId && !previous) return { error: "Esta despesa foi removida. Feche a edição e tente novamente." };
  if (!Number.isSafeInteger(total - (previous?.cents ?? 0) + cents) || cents > MAX_EXPENSE_CENTS) {
    return { error: "O total da viagem ultrapassa o limite em centavos." };
  }
  // O rateio guarda os ids na ordem dos participantes da viagem, como na versão original.
  const participantIds = item.participants.map((person) => person.id).filter((id) => input.participantIds.includes(id));

  const splitMode = input.splitMode ?? "equal";
  let splitValues: number[] | undefined;
  if (splitMode !== "equal") {
    const raw = participantIds.map((id) => input.splitInputs?.[id] ?? "");
    if (splitMode === "amounts") {
      const values = raw.map((value) => (value.trim() ? parseAmount(value) ?? (/^0+(?:[.,]0+)?$/.test(value.trim()) ? 0 : null) : 0));
      if (values.some((value) => value === null)) return { error: "Confira os valores por pessoa." };
      splitValues = values as number[];
      const sum = splitValues.reduce((acc, value) => acc + value, 0);
      if (sum !== cents) {
        return { error: `Os valores por pessoa somam ${(sum / 100).toFixed(2).replace(".", ",")} e a despesa é ${(cents / 100).toFixed(2).replace(".", ",")}.` };
      }
    } else if (splitMode === "percent") {
      const values = raw.map((value) => (value.trim() ? percentToBasisPoints(value) : 0));
      if (values.some((value) => value === null)) return { error: "Use percentuais com até duas casas, como 33,33." };
      splitValues = values as number[];
      if (splitValues.reduce((acc, value) => acc + value, 0) !== 10000) return { error: "Os percentuais precisam somar 100%." };
    } else {
      const values = raw.map((value) => (value.trim() ? Number(value.trim().replace(",", ".")) : 0));
      if (values.some((value) => !Number.isInteger(value) || value < 0 || value > 1000)) {
        return { error: "Use pesos inteiros de 0 a 1000 (ex.: 2 para quem conta em dobro, 1 para meia)." };
      }
      if (!values.some((value) => value > 0)) return { error: "Pelo menos uma pessoa precisa ter peso maior que zero." };
      splitValues = values;
    }
    try {
      computeShares({ cents, participantIds, splitMode, splitValues });
    } catch (error) {
      return { error: (error as Error).message };
    }
  }

  const record: Expense = {
    ...(previous ?? {}),
    id: expenseId ?? newId(),
    description,
    cents,
    date: input.date,
    category: input.category,
    payerId: input.payerId,
    participantIds,
    splitMode: splitMode === "equal" ? undefined : splitMode,
    splitValues,
    currency,
    originalAmount: currency ? originalAmount : undefined,
    rate: currency ? rate : undefined,
  };
  return {
    id: record.id,
    state: replaceActive(state, (trip) => ({
      ...trip,
      expenses: expenseId
        ? trip.expenses.map((expense) => (expense.id === expenseId ? record : expense))
        : [...trip.expenses, record],
    })),
  };
}

export function deleteExpense(state: AppState, expenseId: string): Result {
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      expenses: trip.expenses.filter((expense) => expense.id !== expenseId),
      attachments: (trip.attachments ?? []).filter((attachment) => attachment.expenseId !== expenseId),
    })),
  };
}

// ---------------------------------------------------------------------------
// Pagamentos do acerto
// ---------------------------------------------------------------------------

export interface PaymentInput {
  fromId: string;
  toId: string;
  amount: string;
  date: string;
  note: string;
  /** Quem registra já confirma (administrador ou quem recebeu). */
  confirmed: boolean;
}

export function savePayment(state: AppState, input: PaymentInput, paymentId?: string): Result & { id?: string } {
  const item = activeTrip(state);
  const cents = parseAmount(input.amount);
  if (!input.fromId || !input.toId) return { error: "Escolha quem pagou e quem recebeu." };
  if (input.fromId === input.toId) return { error: "Quem pagou e quem recebeu precisam ser pessoas diferentes." };
  if (cents === null) return { error: "Informe um valor válido acima de R$ 0,00." };
  if (!input.date) return { error: "Informe a data do pagamento." };
  const ids = new Set(item.participants.map((person) => person.id));
  if (!ids.has(input.fromId) || !ids.has(input.toId)) return { error: "A lista de participantes mudou. Feche e tente novamente." };
  const previous = paymentId ? (item.payments ?? []).find((payment) => payment.id === paymentId) : undefined;
  if (paymentId && !previous) return { error: "Este pagamento foi removido." };
  const changedMoney = previous && (previous.cents !== cents || previous.fromId !== input.fromId || previous.toId !== input.toId);
  const record: Payment = {
    ...(previous ?? {}),
    id: paymentId ?? newId(),
    fromId: input.fromId,
    toId: input.toId,
    cents,
    date: input.date,
    note: input.note.trim() || undefined,
    status: input.confirmed ? "confirmed" : changedMoney || !previous ? "pending" : previous.status,
  };
  return {
    id: record.id,
    state: replaceActive(state, (trip) => ({
      ...trip,
      payments: paymentId
        ? (trip.payments ?? []).map((payment) => (payment.id === paymentId ? record : payment))
        : [...(trip.payments ?? []), record],
    })),
  };
}

export function confirmPayment(state: AppState, paymentId: string): Result {
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      payments: (trip.payments ?? []).map((payment) => (payment.id === paymentId ? { ...payment, status: "confirmed" } : payment)),
    })),
  };
}

export function deletePayment(state: AppState, paymentId: string): Result {
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      payments: (trip.payments ?? []).filter((payment) => payment.id !== paymentId),
      attachments: (trip.attachments ?? []).filter((attachment) => attachment.paymentId !== paymentId),
    })),
  };
}

// ---------------------------------------------------------------------------
// Comprovantes
// ---------------------------------------------------------------------------

export function addAttachment(state: AppState, attachment: Omit<Attachment, "storagePath">, extension: string): Result {
  const item = activeTrip(state);
  const record: Attachment = { ...attachment, storagePath: `${item.id}/${attachment.id}.${extension}`, pendingUpload: true };
  return { state: replaceActive(state, (trip) => ({ ...trip, attachments: [...(trip.attachments ?? []), record] })) };
}

export function removeAttachment(state: AppState, attachmentId: string): Result {
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      attachments: (trip.attachments ?? []).filter((attachment) => attachment.id !== attachmentId),
    })),
  };
}
