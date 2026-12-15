// Formato salvo no localStorage sob a chave `rachatrip.web.v1`.
// Os campos novos são opcionais: os dados da versão original continuam válidos.

import type { SplitMode } from "./finance.ts";

export type CategoryKey = "lodging" | "food" | "transport" | "activity" | "shopping" | "other";

export type TripRole = "owner" | "admin" | "participant";

export interface Participant {
  id: string;
  name: string;
  /** Índice de 0 a 5 usado para escolher a cor do avatar. */
  color: number;
  /** "fund" é a caixinha da viagem. */
  kind?: "person" | "fund";
  pixKey?: string;
  /** Celular com DDD, só dígitos (para o lembrete pelo WhatsApp). */
  phone?: string;
  sortKey?: number;
  editedAt?: string;
}

export interface Expense {
  id: string;
  description: string;
  /** Valor em centavos de real (já convertido, se a despesa foi em outra moeda). */
  cents: number;
  category: CategoryKey;
  /** Data no formato AAAA-MM-DD. */
  date: string;
  payerId: string;
  participantIds: string[];
  splitMode?: SplitMode;
  splitValues?: number[];
  /** Moeda original (ISO 4217). Ausente = BRL. */
  currency?: string;
  /** Valor na moeda original, em unidades menores (centavos de dólar, etc.). */
  originalAmount?: number;
  /** Cotação usada: reais por 1 unidade da moeda, como texto decimal. */
  rate?: string;
  createdBy?: string;
  editedAt?: string;
}

/** Pagamento do acerto registrado por alguém do grupo. */
export interface Payment {
  id: string;
  fromId: string;
  toId: string;
  cents: number;
  date: string;
  note?: string;
  status: "pending" | "confirmed";
  createdBy?: string;
  confirmedBy?: string;
  editedAt?: string;
}

/** Comprovante ou nota fiscal ligado a uma despesa ou a um pagamento. */
export interface Attachment {
  id: string;
  expenseId?: string;
  paymentId?: string;
  /** Caminho no Storage: <id da viagem>/<id do anexo>.<extensão> */
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  createdBy?: string;
  editedAt?: string;
  /** Arquivo ainda só no aparelho, aguardando envio. */
  pendingUpload?: boolean;
}

/** Presente nas viagens que estão na nuvem. */
export interface TripSync {
  role: TripRole;
  /** Quem a pessoa deste aparelho é na viagem, se houver. */
  myParticipantId?: string;
}

export interface Trip {
  id: string;
  name: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
  demo?: boolean;
  budgetCents?: number;
  categoryBudgets?: Partial<Record<CategoryKey, number>>;
  participants: Participant[];
  expenses: Expense[];
  payments?: Payment[];
  attachments?: Attachment[];
  sync?: TripSync;
  createdBy?: string;
  editedAt?: string;
}

export interface AppState {
  activeId: string;
  trips: Trip[];
}
