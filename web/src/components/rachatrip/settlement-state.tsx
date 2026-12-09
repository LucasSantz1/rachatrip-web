"use client";

import { CircleCheck, LoaderCircle, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Transfer } from "@/lib/finance";
import { useRachaTrip } from "./provider";
import { EmptyState } from "./ui";

/** Mostra o conteúdo do acerto, o progresso do Web Worker ou o erro. */
export function SettlementState({ children }: { children: (transfers: Transfer[]) => ReactNode }) {
  const { settlement, retrySettlement } = useRachaTrip();
  if (settlement.status === "computing") {
    return (
      <p role="status" className="flex items-center gap-2.5 px-4 py-6 text-subhead text-label-2">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        Calculando o menor número de pagamentos…
      </p>
    );
  }
  if (settlement.status === "failed") {
    return (
      <div role="alert" className="grid justify-items-start gap-3 px-4 py-5 text-subhead text-debit">
        O cálculo foi interrompido.
        <Button variant="secondary" size="sm" onClick={retrySettlement}>
          <RotateCw />
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (!settlement.transfers.length) {
    return (
      <EmptyState icon={CircleCheck} title="Nenhuma transferência pendente">
        Os saldos estão zerados.
      </EmptyState>
    );
  }
  return <>{children(settlement.transfers)}</>;
}
