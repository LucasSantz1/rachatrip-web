"use client";

import { ChevronRight, Link2, MapPin, PiggyBank, Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl, plural, signed } from "@/lib/format";
import { createFund, fundOf } from "@/lib/trip-actions";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { BalanceChart } from "../charts";
import { useRachaTrip } from "../provider";
import { EmptyState, Group, PageTitle, rowClass } from "../ui";

export function PeopleView() {
  const { state, trip, report, openEditor, apply, isAdmin, me } = useRachaTrip();
  const fund = fundOf(trip);
  const balance = new Map(report.people.map((person) => [person.id, person.balance]));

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
          action={
            isAdmin && !trip.demo && trip.participants.length ? (
              <Button size="sm" variant="plain" onClick={() => openEditor({ kind: "share" })}>
                <Link2 />
                Links
              </Button>
            ) : undefined
          }
          footer={
            trip.participants.length
              ? fund
                ? "A caixinha recebe depósitos e paga despesas do grupo. O que sobrar volta para quem depositou no acerto."
                : "Toque numa pessoa para ver o extrato, a chave Pix e o link dela."
              : undefined
          }
        >
          {trip.participants.length ? (
            <ul>
              {trip.participants.map((person) => {
                const paid = trip.expenses.filter((expense) => expense.payerId === person.id).length;
                const shared = trip.expenses.filter((expense) => expense.participantIds.includes(person.id)).length;
                const value = balance.get(person.id) ?? 0;
                return (
                  <li key={person.id} className={cn(rowClass, "p-0 [--inset:4.5rem]")}>
                    <button
                      type="button"
                      onClick={() => openEditor({ kind: "person-detail", personId: person.id })}
                      aria-label={`Ver ${person.name}`}
                      className="group flex min-h-[4.25rem] w-full items-center gap-3.5 px-4 py-2.5 text-left transition-colors hover:bg-fill-4 active:bg-fill-3"
                    >
                      <Avatar person={person} size="lg" />
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <strong className="truncate text-body font-semibold">
                          {person.name}
                          {me?.id === person.id && <span className="ml-1.5 text-footnote font-semibold text-tint-text">você</span>}
                        </strong>
                        <span className="truncate text-footnote text-label-2">
                          {person.kind === "fund"
                            ? `Caixinha do grupo${paid ? ` · pagou ${plural(paid, "despesa")}` : ""}`
                            : `${shared ? `Participa de ${plural(shared, "despesa")}` : "Ainda fora dos rateios"}${paid ? ` · pagou ${paid}` : ""}`}
                        </span>
                      </span>
                      <span className={`money shrink-0 text-subhead font-semibold ${value > 0 ? "text-credit" : value < 0 ? "text-debit" : "text-label-2"}`}>
                        {value ? signed(value) : brl(0)}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-label-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
              {isAdmin && (
                <li className={cn(rowClass, "p-0 [--inset:4.5rem]")}>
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
              )}
              {isAdmin && !fund && (
                <li className={cn(rowClass, "p-0")}>
                  <button
                    type="button"
                    onClick={() => apply(createFund(state), "Caixinha criada. Registre os depósitos de cada pessoa.")}
                    className="flex min-h-14 w-full items-center gap-3.5 px-4 text-left text-body font-semibold text-tint-text transition-colors hover:bg-fill-4"
                  >
                    <span className="grid size-12 place-items-center rounded-full bg-tint-soft">
                      <PiggyBank className="size-5" strokeWidth={2.2} aria-hidden="true" />
                    </span>
                    <span className="grid">
                      Criar caixinha do grupo
                      <span className="text-footnote font-normal text-label-2">Um fundo comum para pagar despesas</span>
                    </span>
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <EmptyState
              icon={UsersRound}
              title="Nenhum participante"
              action={isAdmin ? <Button onClick={() => openEditor({ kind: "person" })}>Adicionar participante</Button> : undefined}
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

