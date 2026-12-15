"use client";

import {
  ArrowLeftRight,
  CalendarDays,
  ChevronRight,
  History,
  Luggage,
  MapPin,
  Pencil,
  QrCode,
  ReceiptText,
  UserPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { categories, categoryKeys } from "@/lib/demo";
import { brl, eventDate, firstName, plural, shortNames, signed, tripDates, tripLengthInDays } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar, AvatarStack } from "../avatar";
import { CategoryIcon, categoryColor } from "../category-icon";
import { BalanceChart, CategoryBar, sortedCategories, TransferRows } from "../charts";
import { ExpenseList } from "../expense-list";
import { useRachaTrip } from "../provider";
import { SettlementState } from "../settlement-state";
import { TripCover } from "../trip-cover";
import { EmptyState, Group } from "../ui";

const RECENT = 6;

export function OverviewView() {
  const { trip, report, settlement, openEditor, isAdmin, me } = useRachaTrip();
  const people = new Map(trip.participants.map((person) => [person.id, person]));
  const transferCount = settlement.status === "ready" ? settlement.transfers.length : settlement.status === "failed" ? "—" : "…";
  const days = tripLengthInDays(trip);
  const lastExpense = [...trip.expenses].sort((left, right) => right.date.localeCompare(left.date))[0];

  return (
    <>
      <Hero />
      {me && <MyCard />}

      <section aria-label="Indicadores da viagem" className="mt-4 grid grid-cols-2 gap-3 lg:mt-5 lg:grid-cols-4 lg:gap-4">
        <Widget icon={Wallet} tone="var(--sys-green)" label="Total da viagem" value={brl(report.total)}>
          {report.total > 0 ? (
            <CategoryBar entries={sortedCategories(report.categories)} total={report.total} className="h-2" />
          ) : (
            <span className="text-footnote text-label-2">Nenhum gasto ainda</span>
          )}
        </Widget>
        <Widget icon={UsersRound} tone="var(--sys-blue)" label="Participantes" value={trip.participants.length} href="/app/pessoas/">
          {trip.participants.length ? (
            <AvatarStack people={trip.participants} size="xs" max={5} />
          ) : (
            <span className="text-footnote text-label-2">Adicione quem vai</span>
          )}
        </Widget>
        <Widget icon={ReceiptText} tone="var(--sys-orange)" label="Despesas" value={trip.expenses.length} href="/app/despesas/">
          <span className="text-footnote text-label-2">
            {lastExpense ? `Última em ${eventDate(lastExpense.date)}` : days ? `Viagem de ${plural(days, "dia")}` : "Lance o primeiro gasto"}
          </span>
        </Widget>
        <Widget icon={ArrowLeftRight} tone="var(--sys-indigo)" label="Transferências" value={transferCount} href="/app/acertos/">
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
                <Link href="/app/despesas/">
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
              receipts={new Set((trip.attachments ?? []).flatMap((attachment) => (attachment.expenseId ? [attachment.expenseId] : [])))}
            />
          ) : (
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
          )}
        </section>

        <div className="grid min-w-0 gap-8 lg:gap-6">
          {(trip.budgetCents || Object.keys(trip.categoryBudgets ?? {}).length > 0) && <BudgetCard />}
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
                  <Link href="/app/acertos/">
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
  const { trip, openEditor, isAdmin } = useRachaTrip();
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
        <div className="flex gap-2">
          {trip.sync && (
            <Button variant="glass-clear" size="icon" aria-label="Histórico da viagem" className="lg:hidden" onClick={() => openEditor({ kind: "history" })}>
              <History className="size-[1.1rem]" />
            </Button>
          )}
          {isAdmin && (
            <Button variant="glass-clear" size="icon" aria-label="Editar viagem" onClick={() => openEditor({ kind: "trip", tripId: trip.id })}>
              <Pencil className="size-[1.1rem]" />
            </Button>
          )}
        </div>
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
            href="/app/pessoas/"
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

/** "Minha conta": o que a pessoa deste aparelho deve ou tem a receber. */
function MyCard() {
  const { trip, report, settlement, openEditor, me } = useRachaTrip();
  if (!me) return null;
  const mine = report.people.find((person) => person.id === me.id);
  const names = shortNames(trip.participants);
  const transfers = settlement.status === "ready" ? settlement.transfers.filter((transfer) => transfer.from === me.id || transfer.to === me.id) : [];
  const balance = mine?.balance ?? 0;
  const pending = (trip.payments ?? []).filter((payment) => payment.status === "pending" && payment.toId === me.id);

  return (
    <section aria-label="Minha conta" className="surface mt-4 grid gap-4 rounded-[1.375rem] p-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-5 sm:p-5 lg:mt-5">
      <button type="button" onClick={() => openEditor({ kind: "person-detail", personId: me.id })} className="pressable flex items-center gap-3 text-left">
        <Avatar person={me} size="lg" />
        <span className="grid">
          <span className="text-footnote font-semibold text-label-2">Olá, {firstName(me.name)}</span>
          <strong className={`money font-rounded text-title2 font-bold ${balance > 0 ? "text-credit" : balance < 0 ? "text-debit" : ""}`}>
            {balance ? signed(balance) : "Tudo certo"}
          </strong>
          <span className="text-footnote text-label-2">{balance > 0 ? "você tem a receber" : balance < 0 ? "você precisa pagar" : "você está em dia"}</span>
        </span>
      </button>
      <div className="grid gap-2">
        {transfers.map((transfer) => {
          const paying = transfer.from === me.id;
          return (
            <div key={`${transfer.from}-${transfer.to}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-fill-4 px-3 py-2">
              <span className="grid min-w-[8rem] flex-1 leading-tight">
                <span className="text-footnote text-label-2">
                  {paying ? "Pagar " : "Receber de "}
                  <strong className="font-semibold text-label">{names.get(paying ? transfer.to : transfer.from)}</strong>
                </span>
                <strong className="money text-body font-semibold">{brl(transfer.cents)}</strong>
              </span>
              {paying && (
                <Button size="sm" variant="secondary" onClick={() => openEditor({ kind: "pix", fromId: transfer.from, toId: transfer.to, cents: transfer.cents })}>
                  <QrCode />
                  Pix
                </Button>
              )}
              <Button size="sm" variant="soft" onClick={() => openEditor({ kind: "payment", fromId: transfer.from, toId: transfer.to, cents: transfer.cents })}>
                {paying ? "Já paguei" : "Recebi"}
              </Button>
            </div>
          );
        })}
        {pending.map((payment) => (
          <button
            key={payment.id}
            type="button"
            onClick={() => openEditor({ kind: "payment", paymentId: payment.id })}
            className="flex items-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--sys-orange)_14%,transparent)] px-3 py-2 text-left text-subhead"
          >
            <span className="flex-1">
              <strong className="font-semibold">{names.get(payment.fromId)}</strong> disse que pagou {brl(payment.cents)}. Confirme o recebimento.
            </span>
            <ChevronRight className="size-4 text-label-3" />
          </button>
        ))}
        {!transfers.length && !pending.length && (
          <p className="text-subhead text-label-2">
            {me.pixKey ? "Nenhum acerto pendente com você." : "Cadastre sua chave Pix para quem te deve pagar com um toque."}
          </p>
        )}
        {!me.pixKey && (
          <Button size="sm" variant="plain" className="justify-self-start" onClick={() => openEditor({ kind: "person-detail", personId: me.id })}>
            <UserPlus />
            Adicionar minha chave Pix
          </Button>
        )}
      </div>
    </section>
  );
}

/** Orçamento total e por categoria, com barra de progresso. */
function BudgetCard() {
  const { trip, report, openEditor, isAdmin } = useRachaTrip();
  const rows = categoryKeys.filter((key) => trip.categoryBudgets?.[key]);
  const used = trip.budgetCents ? report.total / trip.budgetCents : 0;
  const bar = (ratio: number, color: string) => (
    <span className="block h-2 overflow-hidden rounded-full bg-fill-3">
      <span
        className="block h-full rounded-full transition-[width] duration-700"
        style={{ width: `${Math.min(100, ratio * 100)}%`, background: ratio > 1 ? "var(--debit)" : ratio > 0.85 ? "var(--sys-orange)" : color }}
      />
    </span>
  );
  return (
    <Group
      title="Orçamento"
      id="budget-title"
      action={
        isAdmin ? (
          <Button variant="plain" size="sm" className="-mr-2" onClick={() => openEditor({ kind: "trip", tripId: trip.id })}>
            Ajustar
          </Button>
        ) : undefined
      }
    >
      <div className="grid gap-4 p-4">
        {trip.budgetCents ? (
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="money font-rounded text-title3 font-bold">{brl(report.total)}</strong>
              <span className="text-footnote text-label-2">de {brl(trip.budgetCents)}</span>
            </div>
            {bar(used, "var(--tint)")}
            <span className={`text-footnote ${used > 1 ? "font-semibold text-debit" : "text-label-2"}`}>
              {used > 1 ? `Passou ${brl(report.total - trip.budgetCents)} do orçamento` : `Restam ${brl(trip.budgetCents - report.total)} (${Math.round(used * 100)}% usado)`}
            </span>
          </div>
        ) : null}
        {rows.map((key) => {
          const limit = trip.categoryBudgets![key]!;
          const spent = report.categories.get(key) ?? 0;
          return (
            <div key={key} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
              <CategoryIcon category={key} size="sm" className="row-span-2" />
              <span className="flex items-baseline justify-between gap-2 text-subhead">
                <span className="truncate">{categories[key].label}</span>
                <span className="money shrink-0 text-footnote text-label-2">
                  {brl(spent)} / {brl(limit)}
                </span>
              </span>
              {bar(spent / limit, categoryColor(key))}
            </div>
          );
        })}
      </div>
    </Group>
  );
}
