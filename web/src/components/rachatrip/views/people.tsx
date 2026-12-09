"use client";

import { ChevronRight, MapPin, Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { BalanceChart } from "../charts";
import { useRachaTrip } from "../provider";
import { EmptyState, Group, PageTitle, rowClass } from "../ui";

export function PeopleView() {
  const { trip, report, openEditor } = useRachaTrip();

  return (
    <>
      <PageTitle
        kicker={
          <>
            <MapPin className="size-4" aria-hidden="true" />
            {trip.name}
          </>
        }
        title="Participantes"
      />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
        <Group
          title="Pessoas da viagem"
          id="people-title"
          footer={trip.participants.length ? "Para excluir uma pessoa, retire sua participação e seus pagamentos das despesas." : undefined}
        >
          {trip.participants.length ? (
            <ul>
              {trip.participants.map((person) => {
                const paid = trip.expenses.filter((expense) => expense.payerId === person.id).length;
                const shared = trip.expenses.filter((expense) => expense.participantIds.includes(person.id)).length;
                return (
                  <li key={person.id} className={cn(rowClass, "p-0 [--inset:4.5rem]")}>
                    <button
                      type="button"
                      onClick={() => openEditor({ kind: "person", personId: person.id })}
                      aria-label={`Editar ${person.name}`}
                      className="group flex min-h-[4.25rem] w-full items-center gap-3.5 px-4 py-2.5 text-left transition-colors hover:bg-fill-4 active:bg-fill-3"
                    >
                      <Avatar person={person} size="lg" />
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <strong className="truncate text-body font-semibold">{person.name}</strong>
                        <span className="truncate text-footnote text-label-2">
                          {shared ? `Participa de ${plural(shared, "despesa")}` : "Ainda fora dos rateios"}
                          {paid ? ` · pagou ${paid}` : ""}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-label-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
              <li className={cn(rowClass, "p-0")}>
                <button
                  type="button"
                  onClick={() => openEditor({ kind: "person" })}
                  className="flex min-h-14 w-full items-center gap-3.5 px-4 text-left text-body font-semibold text-tint-text transition-colors hover:bg-fill-4"
                >
                  <span className="grid size-12 place-items-center rounded-full bg-tint-soft">
                    <Plus className="size-5" strokeWidth={2.4} aria-hidden="true" />
                  </span>
                  Adicionar participante
                </button>
              </li>
            </ul>
          ) : (
            <EmptyState
              icon={UsersRound}
              title="Nenhum participante"
              action={<Button onClick={() => openEditor({ kind: "person" })}>Adicionar participante</Button>}
            >
              Cadastre as pessoas que vão dividir os gastos.
            </EmptyState>
          )}
        </Group>

        <Group title="Saldos individuais" id="balances-title" footer="Positivo indica valor a receber. Negativo indica valor a pagar.">
          {report.people.length ? (
            <BalanceChart people={report.people} detailed />
          ) : (
            <EmptyState icon={UsersRound} title="Sem saldos para calcular">
              Os saldos aparecem após adicionar participantes.
            </EmptyState>
          )}
        </Group>
      </div>
    </>
  );
}

