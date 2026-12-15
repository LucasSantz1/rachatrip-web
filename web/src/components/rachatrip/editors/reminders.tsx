"use client";

import { Check, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { brl, firstName } from "@/lib/format";
import { reminderText, whatsappUrl } from "@/lib/reminder";
import { useRachaTrip } from "../provider";
import { Sheet } from "../sheet";
import { PersonMark, useSheetState } from "./shared";

/**
 * "Lembrar todos": uma conversa por vez (o navegador não deixa abrir várias
 * janelas de uma vez). Cada toque abre o WhatsApp com a mensagem e o Pix.
 */
export function RemindersSheet() {
  const { trip, settlement, isAdmin, me } = useRachaTrip();
  const sheet = useSheetState();
  const [sent, setSent] = useState<string[]>([]);
  const people = new Map(trip.participants.map((person) => [person.id, person]));
  const transfers = (settlement.status === "ready" ? settlement.transfers : []).filter(
    (transfer) => isAdmin || transfer.to === me?.id,
  );

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title="Lembrar pelo WhatsApp"
      description="Toque em cada pessoa para abrir a conversa com a mensagem pronta."
      submitLabel=""
      onSubmit={() => undefined}
      readOnly
    >
      {transfers.length === 0 ? (
        <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">Ninguém precisa ser lembrado: as contas estão acertadas.</p>
      ) : (
        <ul className="surface overflow-hidden rounded-2xl">
          {transfers.map((transfer) => {
            const from = people.get(transfer.from)!;
            const to = people.get(transfer.to)!;
            const key = `${transfer.from}-${transfer.to}`;
            const done = sent.includes(key);
            return (
              <li key={key} className="flex min-h-16 items-center gap-3 border-b border-separator px-4 py-2 last:border-0">
                <PersonMark person={from} size="md" />
                <span className="grid min-w-0 flex-1">
                  <strong className="truncate text-subhead font-semibold">
                    {firstName(from.name)} → {to.kind === "fund" ? "caixinha" : firstName(to.name)}
                  </strong>
                  <span className="truncate text-footnote text-label-2">
                    {brl(transfer.cents)} · {from.phone ? "abre a conversa direto" : "sem celular: escolha o contato"}
                  </span>
                </span>
                <Button asChild size="sm" variant={done ? "secondary" : "soft"}>
                  <a
                    href={whatsappUrl(reminderText({ tripName: trip.name, from, to, cents: transfer.cents }), from.phone)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setSent((current) => (current.includes(key) ? current : [...current, key]))}
                  >
                    {done ? <Check /> : <MessageCircle />}
                    {done ? "Enviado" : "Lembrar"}
                  </a>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="px-4 text-footnote text-label-2">Cadastre o celular de cada pessoa (em Pessoas) para o WhatsApp abrir direto na conversa certa.</p>
    </Sheet>
  );
}
