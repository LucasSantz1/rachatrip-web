"use client";

import { MapPin, Sparkles, UsersRound } from "lucide-react";
import { brl, plural } from "@/lib/format";
import { BalanceChart, TransferFlow, TransferRows } from "../charts";
import { useRachaTrip } from "../provider";
import { SettlementState } from "../settlement-state";
import { EmptyState, Group, PageTitle } from "../ui";

export function SettlementView() {
  const { trip, report } = useRachaTrip();
  const people = new Map(trip.participants.map((person) => [person.id, person]));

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
            <h2 id="transfers-title" className="mb-2 px-1 text-title3 font-bold">
              Transferências sugeridas
            </h2>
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
                        <TransferRows transfers={transfers} people={people} />
                      </div>
                    </>
                  );
                }}
              </SettlementState>
            </div>
            <p className="mt-2 px-4 text-footnote text-label-2">As transferências são sugestões para o grupo acertar as contas.</p>
          </section>
        </div>

        <Group title="Saldos individuais" id="balances-title" footer="Saldo = total pago − cota nas despesas.">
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
