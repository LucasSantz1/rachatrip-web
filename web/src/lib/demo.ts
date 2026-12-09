import type { CategoryKey, Trip } from "./types.ts";

export interface CategoryInfo {
  label: string;
  /** Tom usado pela interface (cor do ícone e da barra). */
  tone: "indigo" | "orange" | "blue" | "teal" | "pink" | "gray";
}

export const categories: Record<CategoryKey, CategoryInfo> = {
  lodging: { label: "Hospedagem", tone: "indigo" },
  food: { label: "Alimentação", tone: "orange" },
  transport: { label: "Transporte", tone: "blue" },
  activity: { label: "Passeios", tone: "teal" },
  shopping: { label: "Compras", tone: "pink" },
  other: { label: "Outros", tone: "gray" },
};

export const categoryKeys = Object.keys(categories) as CategoryKey[];

export const demoTrip: Trip = {
  id: "floripa-demo",
  name: "Florianópolis",
  destination: "Santa Catarina, Brasil",
  startDate: "2026-11-14",
  endDate: "2026-11-17",
  demo: true,
  participants: [
    { id: "ana", name: "Ana Costa", color: 0 },
    { id: "bruno", name: "Bruno Lima", color: 1 },
    { id: "clara", name: "Clara Martins", color: 2 },
    { id: "diego", name: "Diego Rocha", color: 3 },
  ],
  expenses: [
    { id: "pousada", description: "Pousada na Lagoa", cents: 72_000, category: "lodging", date: "2026-11-17", payerId: "ana", participantIds: ["ana", "bruno", "clara", "diego"] },
    { id: "combustivel", description: "Combustível da viagem", cents: 24_800, category: "transport", date: "2026-11-16", payerId: "bruno", participantIds: ["ana", "bruno", "clara", "diego"] },
    { id: "jantar", description: "Jantar na Lagoa", cents: 18_990, category: "food", date: "2026-11-16", payerId: "clara", participantIds: ["ana", "bruno", "clara", "diego"] },
    { id: "barco", description: "Passeio de barco", cents: 16_000, category: "activity", date: "2026-11-15", payerId: "diego", participantIds: ["ana", "clara"] },
    { id: "mercado", description: "Mercado e lanches", cents: 9_650, category: "food", date: "2026-11-15", payerId: "ana", participantIds: ["ana", "bruno", "clara", "diego"] },
    { id: "estacionamento", description: "Estacionamento na praia", cents: 5_400, category: "transport", date: "2026-11-14", payerId: "bruno", participantIds: ["bruno", "diego"] },
  ],
};
