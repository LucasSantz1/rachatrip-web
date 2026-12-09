// Alterações no estado como funções puras: recebem o estado atual e
// devolvem o próximo, ou uma mensagem de erro para o formulário.
import { MAX_EXPENSE_CENTS, parseAmount } from "./finance.ts";
import type { AppState, CategoryKey, Expense, Participant, Trip } from "./types.ts";

export type Result = { state: AppState; error?: undefined } | { error: string; state?: undefined };

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? [...crypto.getRandomValues(new Uint32Array(4))].join("-");

export const activeTrip = (state: AppState) =>
  state.trips.find((item) => item.id === state.activeId) ?? state.trips[0];

function replaceActive(state: AppState, change: (item: Trip) => Trip): AppState {
  const current = activeTrip(state);
  return { ...state, trips: state.trips.map((item) => (item.id === current.id ? change(item) : item)) };
}

export function selectTrip(state: AppState, id: string): AppState {
  return state.trips.some((item) => item.id === id) ? { ...state, activeId: id } : state;
}

export interface TripInput {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
}

function validateTrip(input: TripInput): string | TripInput {
  const name = input.name.trim();
  const destination = input.destination.trim();
  if (!name) return "Informe o nome da viagem.";
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    return "A data final deve ser igual ou posterior à data inicial.";
  }
  return { name, destination, startDate: input.startDate, endDate: input.endDate };
}

export function createTrip(state: AppState, input: TripInput): Result {
  const clean = validateTrip(input);
  if (typeof clean === "string") return { error: clean };
  const item: Trip = { id: newId(), ...clean, participants: [], expenses: [] };
  return { state: { activeId: item.id, trips: [...state.trips, item] } };
}

export function updateTrip(state: AppState, input: TripInput): Result {
  const clean = validateTrip(input);
  if (typeof clean === "string") return { error: clean };
  return { state: replaceActive(state, (item) => ({ ...item, ...clean })) };
}

export function personIsUsed(item: Trip, personId: string) {
  return item.expenses.some((expense) => expense.payerId === personId || expense.participantIds.includes(personId));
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
  const person: Participant = { id: newId(), name, color: item.participants.length % 6 };
  return {
    id: person.id,
    state: replaceActive(state, (trip) => ({ ...trip, participants: [...trip.participants, person] })),
  };
}

export function deletePerson(state: AppState, personId: string): Result {
  if (personIsUsed(activeTrip(state), personId)) {
    return { error: "Este participante aparece em uma despesa e não pode ser excluído." };
  }
  return {
    state: replaceActive(state, (trip) => ({
      ...trip,
      participants: trip.participants.filter((person) => person.id !== personId),
    })),
  };
}

export interface ExpenseInput {
  description: string;
  amount: string;
  date: string;
  dateValid: boolean;
  category: CategoryKey;
  payerId: string;
  participantIds: string[];
}

export function saveExpense(state: AppState, input: ExpenseInput, total: number, expenseId?: string): Result {
  const item = activeTrip(state);
  const description = input.description.trim();
  const cents = parseAmount(input.amount);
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
  const record: Expense = {
    id: expenseId ?? newId(),
    description,
    cents,
    date: input.date,
    category: input.category,
    payerId: input.payerId,
    participantIds,
  };
  return {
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
    })),
  };
}
