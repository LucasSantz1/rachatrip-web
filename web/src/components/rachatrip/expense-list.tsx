"use client";

import { ChevronRight, Paperclip } from "lucide-react";
import { formatForeign } from "@/lib/currency";
import { categories } from "@/lib/demo";
import { brl, dayTitle, plural, shortNames } from "@/lib/format";
import type { Expense, Participant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";
import { rowClass } from "./ui";

/** Despesas agrupadas por dia, com o total do dia — como no extrato do Apple Card. */
export function ExpenseList({
  expenses,
  people,
  onSelect,
  limit,
  receipts,
}: {
  expenses: Expense[];
  people: Participant[];
  onSelect: (expense: Expense) => void;
  limit?: number;
  /** Despesas com comprovante anexado. */
  receipts?: Set<string>;
}) {
  const names = shortNames(people);
  const headcount = people.filter((person) => person.kind !== "fund").length;
  const sorted = [...expenses].sort((left, right) => right.date.localeCompare(left.date));
  const visible = limit ? sorted.slice(0, limit) : sorted;
  const days: { date: string; items: Expense[]; total: number }[] = [];
  for (const expense of visible) {
    const day = days.at(-1);
    if (day?.date === expense.date) {
      day.items.push(expense);
      day.total += expense.cents;
    } else {
      days.push({ date: expense.date, items: [expense], total: expense.cents });
    }
  }

  return (
    <div className="grid gap-5">
      {days.map((day) => (
        <section key={day.date} aria-label={dayTitle(day.date)}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 px-4 text-footnote font-semibold text-label-2">
            <h3>{dayTitle(day.date)}</h3>
            <span className="money">{brl(day.total)}</span>
          </div>
          <ul className="surface overflow-hidden rounded-2xl">
            {day.items.map((expense) => {
              const payer = names.get(expense.payerId);
              const everyone = expense.participantIds.length === headcount;
              return (
                <li key={expense.id} className={cn(rowClass, "p-0 [--inset:4.25rem]")}>
                  <button
                    type="button"
                    onClick={() => onSelect(expense)}
                    aria-label={`Editar despesa ${expense.description}`}
                    className="group flex min-h-[4.25rem] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-fill-4 active:bg-fill-3"
                  >
                    <CategoryIcon category={expense.category} />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <strong className="flex min-w-0 items-center gap-1.5 text-body font-semibold">
                        <span className="truncate">{expense.description}</span>
                        {receipts?.has(expense.id) && <Paperclip className="size-3.5 shrink-0 text-label-3" aria-label="Com comprovante" />}
                      </strong>
                      <span className="truncate text-footnote text-label-2">
                        {payer ? `${payer} pagou` : "Pagador removido"} ·{" "}
                        {expense.currency && expense.currency !== "BRL" && expense.originalAmount
                          ? formatForeign(expense.originalAmount, expense.currency)
                          : categories[expense.category].label}
                      </span>
                    </span>
                    <span className="grid shrink-0 justify-items-end gap-0.5">
                      <strong className="money text-body font-semibold">{brl(expense.cents)}</strong>
                      <span className="text-footnote text-label-2">
                        {everyone ? "Todos" : plural(expense.participantIds.length, "pessoa")}
                      </span>
                    </span>
                    <ChevronRight className="-mr-1 hidden size-4 shrink-0 text-label-3 transition-transform group-hover:translate-x-0.5 sm:block" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
