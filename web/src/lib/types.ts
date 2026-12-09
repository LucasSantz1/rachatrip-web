// Formato salvo no localStorage sob a chave `rachatrip.web.v1`.
// É o mesmo da versão em `dist/`, então os dados existentes continuam válidos.

export type CategoryKey = "lodging" | "food" | "transport" | "activity" | "shopping" | "other";

export interface Participant {
  id: string;
  name: string;
  /** Índice de 0 a 5 usado para escolher a cor do avatar. */
  color: number;
}

export interface Expense {
  id: string;
  description: string;
  cents: number;
  category: CategoryKey;
  /** Data no formato AAAA-MM-DD. */
  date: string;
  payerId: string;
  participantIds: string[];
}

export interface Trip {
  id: string;
  name: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
  demo?: boolean;
  participants: Participant[];
  expenses: Expense[];
}

export interface AppState {
  activeId: string;
  trips: Trip[];
}
