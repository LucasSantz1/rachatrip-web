// Alerta de orçamento: avisa quando uma despesa faz a categoria (ou a viagem)
// passar de 80% ou de 100% do limite. Só cruzamentos novos, para não repetir.
import { categories } from "./demo.ts";
import { brl } from "./format.ts";
import type { CategoryKey, Trip } from "./types.ts";

const spent = (trip: Trip, category?: CategoryKey) =>
  trip.expenses.filter((expense) => !category || expense.category === category).reduce((sum, expense) => sum + expense.cents, 0);

function crossed(before: number, after: number, limit: number) {
  if (!limit) return null;
  if (before <= limit && after > limit) return "over" as const;
  if (before < limit * 0.8 && after >= limit * 0.8) return "near" as const;
  return null;
}

export interface BudgetAlert {
  tone: "warning" | "info";
  message: string;
}

export function budgetAlert(before: Trip, after: Trip, category: CategoryKey): BudgetAlert | null {
  const limit = after.categoryBudgets?.[category];
  const label = categories[category].label;
  if (limit) {
    const now = spent(after, category);
    const kind = crossed(spent(before, category), now, limit);
    if (kind === "over") return { tone: "warning", message: `${label} passou do orçamento: ${brl(now)} de ${brl(limit)}.` };
    if (kind === "near") return { tone: "info", message: `${label} já usou ${Math.round((now / limit) * 100)}% do orçamento (${brl(limit)}).` };
  }
  if (after.budgetCents) {
    const now = spent(after);
    const kind = crossed(spent(before), now, after.budgetCents);
    if (kind === "over") return { tone: "warning", message: `A viagem passou do orçamento: ${brl(now)} de ${brl(after.budgetCents)}.` };
    if (kind === "near") return { tone: "info", message: `A viagem já usou ${Math.round((now / after.budgetCents) * 100)}% do orçamento.` };
  }
  return null;
}
