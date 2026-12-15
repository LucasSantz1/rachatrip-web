"use client";

import { ChevronRight, CircleCheck, Clock, FileText, MapPin, MessageCircle, Paperclip, QrCode, ReceiptText, Sparkles, UsersRound } from "lucide-react";
import { reminderText, whatsappUrl } from "@/lib/reminder";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { brl, eventDate, plural, shortNames } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { BalanceChart, TransferFlow, TransferRows } from "../charts";
import { useRachaTrip } from "../provider";
import { SettlementState } from "../settlement-state";
import { EmptyState, Group, PageTitle, rowClass } from "../ui";

export function SettlementView() {
  const { trip, report, openEditor, isAdmin, me, settlement } = useRachaTrip();
  const people = new Map(trip.participants.map((person) => [person.id, person]));
  const names = shortNames(trip.participants);
  const payments = [...(trip.payments ?? [])].sort((left, right) => right.date.localeCompare(left.date));
  const attachments = new Set((trip.attachments ?? []).map((attachment) => attachment.paymentId).filter(Boolean));
  const canRegister = (from: string, to: string) => isAdmin || me?.id === from || me?.id === to;

  return (
    <>
      <PageTitle
        kicker={
          <>
            <MapPin className="size-4" aria-hidden="true" />
            {trip.name}
          </>
        }
        title="Acerto de contas"
      />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
        <div className="grid min-w-0 gap-8 lg:gap-6">
          <section aria-labelledby="transfers-title" className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <h2 id="transfers-title" className="text-title3 font-bold">
                Transferências sugeridas
              </h2>
              {settlement.status === "ready" && settlement.transfers.length > 0 && (isAdmin || settlement.transfers.some((transfer) => transfer.to === me?.id)) && (
                <Button size="sm" variant="plain" onClick={() => openEditor({ kind: "reminders" })}>
                  <MessageCircle />
                  Lembrar todos
                </Button>
              )}
            </div>
            <div className="surface overflow-hidden rounded-2xl" aria-live="polite">
              <SettlementState>
                {(transfers) => {
                  const moved = transfers.reduce((sum, transfer) => sum + transfer.cents, 0);
                  const involved = new Set(transfers.flatMap((transfer) => [transfer.from, transfer.to])).size;
                  return (
                    <>
                      <div className="flex items-start gap-3.5 px-4 pt-5 pb-2 sm:px-5">
                        <span className="grid size-11 shrink-0 place-items-center rounded-[0.8rem] bg-tint-soft text-tint-text">
                          <Sparkles className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-rounded text-title2 font-bold">
                            {transfers.length === 1 ? "1 transferência zera tudo" : `${transfers.length} transferências zeram tudo`}
                          </p>
                          <p className="mt-0.5 text-subhead text-label-2">
                            O menor número de pagamentos para {plural(involved, "pessoa")} ficarem quites. Ao todo, {brl(moved)} mudam de mãos.
                          </p>
                        </div>
                      </div>
                      <div className="px-2 py-4 sm:px-6">
                        <TransferFlow transfers={transfers} people={people} />
                      </div>
                      <div className="border-t border-separator/70">
                        <TransferRows
                          transfers={transfers}
                          people={people}
                          actions={(transfer) => (
                            <>
                              {people.get(transfer.to)?.kind !== "fund" && (
                                <Button size="sm" variant="secondary" onClick={() => openEditor({ kind: "pix", fromId: transfer.from, toId: transfer.to, cents: transfer.cents })}>
                                  <QrCode />
                                  Pix
                                </Button>
                              )}
                              {(isAdmin || me?.id === transfer.to) && (
                                <Button asChild size="icon-sm" variant="secondary" aria-label={`Lembrar ${names.get(transfer.from)} pelo WhatsApp`} title="Lembrar pelo WhatsApp">
                                  <a
                                    href={whatsappUrl(
                                      reminderText({ tripName: trip.name, from: people.get(transfer.from)!, to: people.get(transfer.to)!, cents: transfer.cents }),
                                      people.get(transfer.from)?.phone,
                                    )}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    <MessageCircle />
                                  </a>
                                </Button>
                              )}
                              {canRegister(transfer.from, transfer.to) && (
                                <Button
                                  size="sm"
                                  variant="soft"
                                  onClick={() => openEditor({ kind: "payment", fromId: transfer.from, toId: transfer.to, cents: transfer.cents })}
                                >
                                  <ReceiptText />
                                  Já foi pago
                                </Button>
                              )}
                            </>
                          )}
                        />
                      </div>
                    </>
                  );
                }}
              </SettlementState>
            </div>
            <p className="mt-2 px-4 text-footnote text-label-2">
              As transferências são sugestões. Ao registrar um pagamento, o acerto é recalculado.
            </p>
          </section>

          <Group
            title="Pagamentos registrados"
            id="payments-title"
            footer={payments.some((payment) => payment.status === "pending") ? "Pagamentos pendentes só entram no saldo depois que quem recebeu confirmar." : undefined}
          >
            {payments.length ? (
              <ul>
                {payments.map((payment) => {
                  const sender = people.get(payment.fromId);
                  const receiver = people.get(payment.toId);
                  if (!sender || !receiver) return null;
                  const pending = payment.status === "pending";
                  return (
                    <li key={payment.id} className={cn(rowClass, "p-0 [--inset:4.6rem]")}>
                      <button
                        type="button"
                        onClick={() => openEditor({ kind: "payment", paymentId: payment.id })}
                        className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4"
                      >
                        <span className="flex shrink-0 items-center">
                          <Avatar person={sender} size="sm" ring />
                          <Avatar person={receiver} size="sm" ring className="-ml-2" />
                        </span>
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-subhead">
                            <strong className="font-semibold">{names.get(payment.fromId)}</strong>
                            <span className="text-label-2"> pagou </span>
                            <strong className="font-semibold">{names.get(payment.toId)}</strong>
                          </span>
                          <span className="flex items-center gap-1 text-footnote text-label-2">
                            {pending ? <Clock className="size-3.5 text-[var(--sys-orange)]" /> : <CircleCheck className="size-3.5 text-credit" />}
                            {pending ? "Aguardando confirmação" : "Confirmado"} · {eventDate(payment.date)}
                            {attachments.has(payment.id) && <Paperclip className="size-3.5" aria-label="Com comprovante" />}
                          </span>
                        </span>
                        <strong className={cn("money text-body font-semibold", pending && "text-label-2")}>{brl(payment.cents)}</strong>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={ReceiptText} title="Nenhum pagamento ainda">
                Quando alguém pagar a sua parte, toque em “Já foi pago” e anexe o comprovante.
              </EmptyState>
            )}
          </Group>
        </div>

        <div className="grid min-w-0 gap-8 lg:gap-6">
        <Link href="/app/fechamento/" className="pressable surface group flex items-center gap-3.5 rounded-2xl p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-[0.8rem] bg-tint-soft text-tint-text">
            <FileText className="size-5" />
          </span>
          <span className="grid min-w-0 flex-1">
            <strong className="text-body font-semibold">Fechamento da viagem</strong>
            <span className="text-footnote text-label-2">Resumo para mandar no grupo, imprimir ou salvar em PDF</span>
          </span>
          <ChevronRight className="size-4 text-label-3 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Group title="Saldos individuais" id="balances-title" footer="Saldo = total pago − cota nas despesas + pagamentos feitos − pagamentos recebidos.">
          {report.people.length ? (
            <BalanceChart people={report.people} detailed />
          ) : (
            <EmptyState icon={UsersRound} title="Sem saldos para calcular">
              Os saldos aparecem após adicionar participantes.
            </EmptyState>
          )}
        </Group>
        </div>
      </div>
    </>
  );
}
