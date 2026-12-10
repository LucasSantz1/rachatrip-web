"use client";

import { CircleCheck, Clock, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmPaymentOnline } from "@/lib/cloud";
import { decimalInput, localToday, shortNames } from "@/lib/format";
import { confirmPayment, peopleOf, savePayment } from "@/lib/trip-actions";
import type { Payment } from "@/lib/types";
import { useRachaTrip } from "../provider";
import { Field, groupInputClass, Sheet } from "../sheet";
import { persistReceipts, ReceiptsField, type DraftReceipt } from "./receipts";
import { PersonChoice, useSheetState } from "./shared";

/** Registrar ou editar um pagamento do acerto (ou um depósito na caixinha). */
export function PaymentEditor({
  payment,
  fromId,
  toId,
  cents,
}: {
  payment?: Payment;
  fromId?: string;
  toId?: string;
  cents?: number;
}) {
  const { state, trip, apply, openEditor, isAdmin, me, canEdit } = useRachaTrip();
  const sheet = useSheetState();
  const people = peopleOf(trip);
  const names = shortNames(trip.participants);
  const readOnly = Boolean(payment && !canEdit(payment));
  // Participante comum só registra pagamentos em que ele mesmo está.
  const restricted = !isAdmin && Boolean(trip.sync);

  const [from, setFrom] = useState(payment?.fromId ?? fromId ?? (restricted ? me?.id : undefined) ?? people[0]?.id ?? "");
  const [to, setTo] = useState(payment?.toId ?? toId ?? trip.participants.find((person) => person.id !== from)?.id ?? "");
  const [amount, setAmount] = useState(payment ? decimalInput(payment.cents) : cents ? decimalInput(cents) : "");
  const [date, setDate] = useState(payment?.date ?? localToday());
  const [note, setNote] = useState(payment?.note ?? "");
  const [drafts, setDrafts] = useState<DraftReceipt[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  const toFund = trip.participants.find((person) => person.id === to)?.kind === "fund";
  // Administrador ou quem recebeu: já entra confirmado. Quem pagou: fica pendente.
  const confirmsNow = !trip.sync || isAdmin || (me?.id === to && !toFund);
  const canConfirm = payment?.status === "pending" && (isAdmin || !trip.sync || me?.id === payment.toId);
  const existing = (trip.attachments ?? []).filter((attachment) => payment && attachment.paymentId === payment.id);

  const submit = async () => {
    if (restricted && me && from !== me.id && to !== me.id) {
      return sheet.setError("Você só pode registrar pagamentos feitos por você ou para você.");
    }
    const result = savePayment(state, { fromId: from, toId: to, amount, date, note, confirmed: confirmsNow }, payment?.id);
    const error = apply(result, payment ? "Pagamento atualizado." : toFund ? "Depósito registrado." : confirmsNow ? "Pagamento registrado." : "Pagamento enviado para confirmação.");
    if (error) return sheet.setError(error);
    await persistReceipts({ paymentId: result.id }, drafts, removed);
    sheet.close();
  };

  const confirm = async () => {
    if (!payment) return;
    setConfirming(true);
    try {
      if (!trip.sync || isAdmin) {
        apply(confirmPayment(state, payment.id), "Pagamento confirmado.");
      } else {
        await confirmPaymentOnline(payment.id);
        toast.success("Pagamento confirmado.");
      }
      sheet.close();
    } catch (error) {
      sheet.setError((error as Error).message);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title={readOnly ? "Pagamento" : payment ? "Editar pagamento" : toFund ? "Depósito na caixinha" : "Registrar pagamento"}
      submitLabel={payment ? "Salvar alterações" : "Registrar"}
      onSubmit={submit}
      error={sheet.error}
      readOnly={readOnly}
      footerStart={
        payment && !readOnly ? (
          <Button type="button" variant="destructive" onClick={() => openEditor({ kind: "delete-payment", paymentId: payment.id })}>
            <Trash2 />
            Excluir
          </Button>
        ) : undefined
      }
    >
      {payment && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-fill-4 px-4 py-3">
          <span className="flex items-center gap-2 text-subhead font-semibold">
            {payment.status === "confirmed" ? <CircleCheck className="size-5 text-credit" /> : <Clock className="size-5 text-[var(--sys-orange)]" />}
            {payment.status === "confirmed" ? "Confirmado" : `Aguardando ${names.get(payment.toId)} confirmar`}
          </span>
          {canConfirm && (
            <Button type="button" size="sm" onClick={confirm} disabled={confirming}>
              Confirmar recebimento
            </Button>
          )}
        </div>
      )}

      <label className="surface grid justify-items-center gap-1 rounded-2xl px-4 pt-4 pb-3">
        <span className="text-footnote font-semibold text-label-2">Valor pago (R$)</span>
        <span className="flex items-baseline gap-1.5 font-rounded">
          <span className="text-title2 font-semibold text-label-2">R$</span>
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            readOnly={readOnly}
            aria-label="Valor pago em reais"
            size={Math.max(4, (amount || "0,00").length)}
            className="money w-auto max-w-[11ch] min-w-[3ch] bg-transparent text-left text-[2.75rem] leading-tight font-bold outline-none [field-sizing:content] placeholder:text-label-4"
          />
        </span>
      </label>

      <Field label="Quem pagou">
        <PersonChoice label="Quem pagou" name="from" people={trip.participants.filter((person) => person.id !== to)} value={from} onChange={setFrom} disabled={readOnly} />
      </Field>
      <Field label={toFund ? "Para" : "Quem recebeu"}>
        <PersonChoice label="Quem recebeu" name="to" people={trip.participants.filter((person) => person.id !== from)} value={to} onChange={setTo} disabled={readOnly} />
      </Field>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[11rem_1fr] sm:gap-3">
        <Field label="Data" htmlFor="payment-date">
          <Input id="payment-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} readOnly={readOnly} className={groupInputClass} />
        </Field>
        <Field label="Observação (opcional)" htmlFor="payment-note">
          <Input
            id="payment-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={140}
            placeholder="Ex.: Pix pelo Nubank"
            readOnly={readOnly}
            className={groupInputClass}
          />
        </Field>
      </div>

      {!readOnly && !confirmsNow && !payment && (
        <p className="rounded-xl bg-fill-4 px-4 py-3 text-footnote text-label-2">
          O pagamento fica pendente até {names.get(to) ?? "quem recebeu"} ou um administrador confirmar. Anexe o comprovante para agilizar.
        </p>
      )}

      <ReceiptsField existing={existing} drafts={drafts} setDrafts={setDrafts} removed={removed} setRemoved={setRemoved} readOnly={readOnly} />
    </Sheet>
  );
}
