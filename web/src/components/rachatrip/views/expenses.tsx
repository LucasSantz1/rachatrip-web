"use client";

import { MapPin, ReceiptText, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { categories, categoryKeys } from "@/lib/demo";
import { brl, plural, searchable } from "@/lib/format";
import type { CategoryKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "../category-icon";
import { CategoryBreakdown } from "../charts";
import { ExpenseList } from "../expense-list";
import { useRachaTrip } from "../provider";
import { EmptyState, Group, PageTitle } from "../ui";

export function ExpensesView() {
  const { trip, report, openEditor, isAdmin } = useRachaTrip();
  const [query, setQuery] = useState("");

  // Atalho do ícone do app instalado: /despesas/?nova=1 abre o formulário.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("nova") !== "1") return;
    url.searchParams.delete("nova");
    window.history.replaceState(null, "", url.pathname + url.search);
    openEditor({ kind: "expense" });
  }, [openEditor]);
  const [category, setCategory] = useState<CategoryKey | "">("");
  const people = new Map(trip.participants.map((person) => [person.id, person]));
  const term = searchable(query.trim());
  const filtered = trip.expenses.filter((expense) => {
    const name = people.get(expense.payerId)?.name ?? "";
    const text = searchable(`${expense.description} ${name} ${categories[expense.category].label}`);
    return (!category || expense.category === category) && text.includes(term);
  });
  const filteredTotal = filtered.reduce((sum, expense) => sum + expense.cents, 0);
  const used = new Set(trip.expenses.map((expense) => expense.category));

  return (
    <>
      <PageTitle
        kicker={
          <>
            <MapPin className="size-4" aria-hidden="true" />
            {trip.name}
          </>
        }
        title="Despesas"
      />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
        <section aria-label="Lançamentos" className="min-w-0">
          {trip.expenses.length > 0 && (
            <div className="mb-5 grid gap-3">
              <label className="relative block">
                <span className="sr-only">Buscar despesa</span>
                <Search className="pointer-events-none absolute top-1/2 left-3 size-[1.1rem] -translate-y-1/2 text-label-2" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar por descrição, pessoa ou categoria"
                  className="h-11 w-full rounded-xl bg-fill-3 pr-10 pl-10 text-body outline-none placeholder:text-label-2 focus-visible:bg-elevated focus-visible:shadow-[0_0_0_3px_var(--tint-soft),0_0_0_1px_var(--tint)] [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Limpar busca"
                    className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-label-2 hover:bg-fill-3"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </label>
              <div role="radiogroup" aria-label="Filtrar por categoria" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">
                <Chip active={!category} onClick={() => setCategory("")}>
                  Todas
                </Chip>
                {categoryKeys
                  .filter((key) => used.has(key))
                  .map((key) => (
                    <Chip key={key} active={category === key} onClick={() => setCategory(category === key ? "" : key)}>
                      <CategoryIcon category={key} size="sm" className="-ml-1.5 size-6 rounded-full [&_svg]:size-3.5" />
                      {categories[key].label}
                    </Chip>
                  ))}
              </div>
            </div>
          )}

          {(query || category) && filtered.length > 0 && (
            <p className="mb-3 px-1 text-footnote text-label-2" role="status">
              {plural(filtered.length, "despesa")} · {brl(filteredTotal)}
            </p>
          )}

          {!trip.expenses.length ? (
            <div className="surface rounded-2xl">
              <EmptyState
                icon={ReceiptText}
                title="Nenhuma despesa lançada"
                action={
                  trip.participants.length ? (
                    <Button onClick={() => openEditor({ kind: "expense" })}>Nova despesa</Button>
                  ) : !isAdmin ? undefined : (
                    <Button variant="soft" onClick={() => openEditor({ kind: "person" })}>
                      Adicionar participante
                    </Button>
                  )
                }
              >
                {trip.participants.length
                  ? "Registre o primeiro gasto da viagem."
                  : "Adicione um participante para lançar a primeira despesa."}
              </EmptyState>
            </div>
          ) : filtered.length ? (
            <ExpenseList
              expenses={filtered}
              people={trip.participants}
              onSelect={(expense) => openEditor({ kind: "expense", expenseId: expense.id })}
              receipts={new Set((trip.attachments ?? []).flatMap((attachment) => (attachment.expenseId ? [attachment.expenseId] : [])))}
            />
          ) : (
            <div className="surface rounded-2xl">
              <EmptyState icon={Search} title="Nenhuma despesa encontrada">
                Tente outro termo ou categoria.
              </EmptyState>
            </div>
          )}
        </section>

        {report.categories.size > 0 && (
          <Group title="Gastos por categoria" id="category-title" className="lg:sticky lg:top-24">
            <CategoryBreakdown map={report.categories} total={report.total} />
          </Group>
        )}
      </div>
    </>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "pressable flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-subhead font-semibold transition-colors",
        active ? "bg-label text-grouped" : "surface text-label hover:bg-fill-4",
      )}
    >
      {children}
    </button>
  );
}
