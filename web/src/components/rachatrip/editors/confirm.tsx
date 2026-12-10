"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { brl, shortNames } from "@/lib/format";
import { deleteExpense, deletePayment, deletePerson } from "@/lib/trip-actions";
import { useRachaTrip, type Editor } from "../provider";

/** Alerta de exclusão no estilo do iOS. */
export function ConfirmDeletion({ editor }: { editor: Extract<Editor, { kind: "delete-expense" | "delete-person" | "delete-payment" }> }) {
  const { state, trip, apply, closeEditor } = useRachaTrip();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string>();
  const names = shortNames(trip.participants);
  const target =
    editor.kind === "delete-expense"
      ? (() => {
          const expense = trip.expenses.find((item) => item.id === editor.expenseId);
          return expense && { id: expense.id, label: expense.description, title: "Excluir despesa?", done: "Despesa excluída.", run: deleteExpense };
        })()
      : editor.kind === "delete-person"
        ? (() => {
            const person = trip.participants.find((item) => item.id === editor.personId);
            return person && { id: person.id, label: person.name, title: person.kind === "fund" ? "Excluir caixinha?" : "Excluir participante?", done: "Excluído.", run: deletePerson };
          })()
        : (() => {
            const payment = trip.payments?.find((item) => item.id === editor.paymentId);
            return (
              payment && {
                id: payment.id,
                label: `${names.get(payment.fromId)} → ${names.get(payment.toId)}, ${brl(payment.cents)}`,
                title: "Excluir pagamento?",
                done: "Pagamento excluído.",
                run: deletePayment,
              }
            );
          })();
  if (!target) return null;

  const close = () => {
    setOpen(false);
    setTimeout(closeEditor, 200);
  };
  const confirm = () => {
    const message = apply(target.run(state, target.id), target.done);
    if (message) return setError(message);
    close();
  };

  // Alerta no estilo do iOS: título, mensagem e botões separados por linhas finas.
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="w-[17.5rem] max-w-[calc(100%-3rem)] gap-0 overflow-hidden rounded-[1.6rem] bg-elevated p-0 text-center sm:max-w-[19rem]">
        <div className="px-5 pt-5 pb-4">
          <DialogTitle className="text-headline font-semibold">{target.title}</DialogTitle>
          <DialogDescription className="mt-1.5 text-footnote text-label-2 [overflow-wrap:anywhere]">
            Excluir <strong className="font-semibold text-label">{target.label}</strong> desta viagem? Essa ação não pode ser desfeita.
          </DialogDescription>
          {error && (
            <p role="alert" className="mt-3 rounded-lg bg-debit-soft px-3 py-2 text-footnote text-debit">
              {error}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 border-t border-separator">
          <button type="button" onClick={close} className="h-12 border-r border-separator text-body font-medium text-tint-text hover:bg-fill-4" autoFocus>
            Cancelar
          </button>
          <button type="button" onClick={confirm} className="h-12 text-body font-semibold text-debit hover:bg-fill-4">
            Excluir
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
