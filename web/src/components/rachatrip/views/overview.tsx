"use client";

import { ArrowLeftRight, CalendarDays, ChevronRight, Luggage, MapPin, Pencil, ReceiptText, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { brl, eventDate, plural, tripDates, tripLengthInDays } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AvatarStack } from "../avatar";
import { BalanceChart, CategoryBar, sortedCategories, TransferRows } from "../charts";
import { ExpenseList } from "../expense-list";
import { useRachaTrip } from "../provider";
import { SettlementState } from "../settlement-state";
import { TripCover } from "../trip-cover";
import { EmptyState, Group } from "../ui";

const RECENT = 6;

export function OverviewView() {
  const { trip, report, settlement, openEditor } = useRachaTrip();
  const people = new Map(trip.participants.map((person) => [person.id, person]));
  const transferCount = settlement.status === "ready" ? settlement.transfers.length : settlement.status === "failed" ? "—" : "…";
  const days = tripLengthInDays(trip);
  const lastExpense = [...trip.expenses].sort((left, right) => right.date.localeCompare(left.date))[0];

  return (
    <>
      <Hero />

      <section aria-label="Indicadores da viagem" className="mt-4 grid grid-cols-2 gap-3 lg:mt-5 lg:grid-cols-4 lg:gap-4">
        <Widget icon={Wallet} tone="var(--sys-green)" label="Total da viagem" value={brl(report.total)}>
          {report.total > 0 ? (
            <CategoryBar entries={sortedCategories(report.categories)} total={report.total} className="h-2" />
          ) : (
            <span className="text-footnote text-label-2">Nenhum gasto ainda</span>
          )}
        </Widget>
        <Widget icon={UsersRound} tone="var(--sys-blue)" label="Participantes" value={trip.participants.length} href="/pessoas/">
          {trip.participants.length ? (
            <AvatarStack people={trip.participants} size="xs" max={5} />
          ) : (
            <span className="text-footnote text-label-2">Adicione quem vai</span>
          )}
        </Widget>
        <Widget icon={ReceiptText} tone="var(--sys-orange)" label="Despesas" value={trip.expenses.length} href="/despesas/">
          <span className="text-footnote text-label-2">
            {lastExpense ? `Última em ${eventDate(lastExpense.date)}` : days ? `Viagem de ${plural(days, "dia")}` : "Lance o primeiro gasto"}
          </span>
        </Widget>
        <Widget icon={ArrowLeftRight} tone="var(--sys-indigo)" label="Transferências" value={transferCount} href="/acertos/">
          <span className="text-footnote text-label-2">para zerar as contas</span>
        </Widget>
      </section>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
        <section aria-labelledby="recent-title" className="min-w-0">
          <div className="mb-2 flex min-h-8 items-end justify-between gap-3 px-1">
            <h2 id="recent-title" className="text-title3 font-bold">
              Despesas
            </h2>
            {trip.expenses.length > 0 && (
              <Button asChild variant="plain" size="sm" className="-mr-2">
                <Link href="/despesas/">
                  {trip.expenses.length > RECENT ? `Ver todas (${trip.expenses.length})` : "Buscar e filtrar"}
                  <ChevronRight />
                </Link>
              </Button>
            )}
          </div>
          {trip.expenses.length ? (
            <ExpenseList
              expenses={trip.expenses}
              people={trip.participants}
              limit={RECENT}
              onSelect={(expense) => openEditor({ kind: "expense", expenseId: expense.id })}
            />
          ) : (
            <div className="surface rounded-2xl">
              <EmptyState
                icon={ReceiptText}
                title="Nenhuma despesa lançada"
                action={
                  trip.participants.length ? (
                    <Button onClick={() => openEditor({ kind: "expense" })}>Nova despesa</Button>
                  ) : (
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
          )}
        </section>

        <div className="grid min-w-0 gap-8 lg:gap-6">
          <Group title="Saldos individuais" id="balances-title">
            {report.people.length ? (
              <BalanceChart people={report.people} />
            ) : (
              <EmptyState icon={UsersRound} title="Sem saldos para calcular">
                Os saldos aparecem após adicionar participantes.
              </EmptyState>
            )}
          </Group>
          <Group
            title="Acerto de contas"
            id="transfers-title"
            action={
              settlement.status === "ready" && settlement.transfers.length > 0 ? (
                <Button asChild variant="plain" size="sm" className="-mr-2">
                  <Link href="/acertos/">
                    Ver diagrama
                    <ChevronRight />
                  </Link>
                </Button>
              ) : undefined
            }
          >
            <div aria-live="polite">
              <SettlementState>{(transfers) => <TransferRows transfers={transfers} people={people} />}</SettlementState>
            </div>
          </Group>
        </div>
      </div>
    </>
  );
}

function Hero() {
  const { trip, openEditor } = useRachaTrip();
  const dates = tripDates(trip);
  return (
    <section
      aria-label="Dados da viagem"
      className="relative isolate flex h-[17.5rem] flex-col justify-between overflow-hidden rounded-[1.75rem] p-4 text-white shadow-[0_18px_50px_-18px_rgb(0_0_0/0.45)] sm:h-[20rem] sm:p-5 lg:h-[22.5rem] lg:rounded-[2rem] lg:p-7"
    >
      <TripCover trip={trip} priority className="absolute inset-0 -z-20" sizes="(min-width: 1024px) 70vw, 100vw" />
      {/* Escurecimento para legibilidade (HIG: ~35% sobre conteúdo claro) */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.62),rgb(0_0_0/0.2)_48%,rgb(0_0_0/0.08)_75%,rgb(0_0_0/0.18))]" />

      <div className="flex items-start justify-between gap-3">
        {trip.demo ? (
          <span className="glass-clear inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold">
            <Luggage className="size-3.5" aria-hidden="true" />
            Viagem demonstrativa
          </span>
        ) : (
          <span />
        )}
        <Button variant="glass-clear" size="icon" aria-label="Editar viagem" onClick={() => openEditor({ kind: "trip", tripId: trip.id })}>
          <Pencil className="size-[1.1rem]" />
        </Button>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[2.375rem] leading-[1.05] font-bold tracking-[-0.03em] [overflow-wrap:anywhere] [text-shadow:0_2px_18px_rgb(0_0_0/0.25)] sm:text-[3rem] lg:text-[3.75rem]">
            {trip.name}
          </h1>
          {(trip.destination || dates) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-subhead font-medium text-white/92">
              {trip.destination && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" aria-hidden="true" />
                  {trip.destination}
                </span>
              )}
              {dates && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4" aria-hidden="true" />
                  {dates}
                </span>
              )}
            </div>
          )}
        </div>
        {trip.participants.length > 0 && (
          <Link
            href="/pessoas/"
            className="glass-clear pressable hidden h-11 items-center gap-2.5 rounded-full pr-4 pl-1.5 text-subhead font-semibold sm:inline-flex"
          >
            <AvatarStack people={trip.participants} size="sm" className="[&>span]:ring-white/40" />
            {plural(trip.participants.length, "pessoa")}
          </Link>
        )}
      </div>
    </section>
  );
}

function Widget({
  icon: Icon,
  tone,
  label,
  value,
  href,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: ReactNode;
  href?: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-footnote font-semibold text-label-2">
        <span className="grid size-6 place-items-center rounded-[0.45rem] text-white" style={{ background: tone }}>
          <Icon className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        </span>
        {label}
        {href && <ChevronRight className="ml-auto size-4 text-label-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
      </span>
      <strong className="money mt-2 block truncate font-rounded text-title2 font-bold sm:text-title1">{value}</strong>
      <span className="mt-2.5 flex min-h-6 items-center">{children}</span>
    </>
  );
  const className = cn("surface group block min-w-0 rounded-[1.375rem] p-4", href && "pressable hover:shadow-[0_6px_24px_-8px_rgb(0_0_0/0.18),var(--card-shadow)]");
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
