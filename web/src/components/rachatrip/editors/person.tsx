"use client";

import { ArrowRight, Link2, PiggyBank, QrCode, RefreshCw, Trash2, UserRoundCheck } from "lucide-react";
import QRCode from "qrcode";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { participantLink, rotateParticipantLink, setMyParticipant } from "@/lib/cloud";
import { categories } from "@/lib/demo";
import { computeShares } from "@/lib/finance";
import { brl, eventDate, firstName, shortNames, signed } from "@/lib/format";
import { normalizePixKey, pixKeyLabel } from "@/lib/pix";
import { formatPhone } from "@/lib/reminder";
import { personIsUsed, savePerson, setPhone, setPixKey } from "@/lib/trip-actions";
import type { Participant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { CategoryIcon } from "../category-icon";
import { useRachaTrip } from "../provider";
import { Field, groupInputClass, Sheet } from "../sheet";
import { rowClass } from "../ui";
import { CopyButton, groupBodyClass, InfoRow, PersonMark, ShareButton, useSheetState } from "./shared";

export function PersonEditor({ person, continueExpense = false }: { person?: Participant; continueExpense?: boolean }) {
  const { state, trip, apply, openEditor } = useRachaTrip();
  const sheet = useSheetState();
  const [name, setName] = useState(person?.name ?? "");
  const canDelete = person && !personIsUsed(trip, person.id);

  const submit = () => {
    const result = savePerson(state, name, person?.id);
    const error = apply(result, person ? "Participante atualizado." : "Participante adicionado.");
    if (error) return sheet.setError(error);
    if (continueExpense) {
      openEditor({ kind: "expense" });
      return;
    }
    sheet.close();
  };

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title={person ? "Editar participante" : "Adicionar participante"}
      description={
        continueExpense
          ? "Cadastre quem pagou para lançar a despesa."
          : person && !canDelete
            ? "Para excluir esta pessoa, retire sua participação e seus pagamentos das despesas."
            : undefined
      }
      submitLabel={person ? "Salvar alterações" : "Adicionar"}
      onSubmit={submit}
      error={sheet.error}
      footerStart={
        canDelete ? (
          <Button type="button" variant="destructive" onClick={() => openEditor({ kind: "delete-person", personId: person.id })}>
            <Trash2 />
            Excluir
          </Button>
        ) : undefined
      }
    >
      <div className="grid justify-items-center gap-2 pt-1">
        {person?.kind === "fund" ? (
          <PersonMark person={person} size="lg" />
        ) : (
          <Avatar person={{ name: name.trim() || "?", color: person?.color ?? trip.participants.length % 6 }} size="xl" className="size-20 text-title1" />
        )}
      </div>
      <Field label={person?.kind === "fund" ? "Nome da caixinha" : "Nome do participante"} htmlFor="person-name">
        <Input
          id="person-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={56}
          placeholder="Ex.: Marina Santos"
          autoFocus
          required
          className={groupInputClass}
        />
      </Field>
    </Sheet>
  );
}

/** Extrato da pessoa: saldo, o que falta acertar, Pix, link pessoal e despesas. */
export function PersonDetail({ person }: { person: Participant }) {
  const { state, trip, report, settlement, apply, openEditor, isAdmin, me, cloud } = useRachaTrip();
  const sheet = useSheetState();
  const names = shortNames(trip.participants);
  const summary = report.people.find((item) => item.id === person.id);
  const isMe = me?.id === person.id;
  const isFund = person.kind === "fund";
  const canEditPix = !isFund && (isAdmin || isMe);
  const [pixInput, setPixInput] = useState(person.pixKey ?? "");
  const [editingPix, setEditingPix] = useState(!person.pixKey && canEditPix);
  const [phoneInput, setPhoneInput] = useState(formatPhone(person.phone));
  const [editingPhone, setEditingPhone] = useState(false);
  const [link, setLink] = useState<string>();
  const [qr, setQr] = useState<string>();
  const [busy, setBusy] = useState(false);

  const transfers = settlement.status === "ready" ? settlement.transfers.filter((transfer) => transfer.from === person.id || transfer.to === person.id) : [];
  const expenses = trip.expenses
    .filter((expense) => expense.payerId === person.id || expense.participantIds.includes(person.id))
    .sort((left, right) => right.date.localeCompare(left.date));
  const payments = (trip.payments ?? []).filter((payment) => payment.fromId === person.id || payment.toId === person.id);
  const key = person.pixKey ? normalizePixKey(person.pixKey) : null;

  const run = async (task: () => Promise<string>) => {
    setBusy(true);
    try {
      const url = await task();
      setLink(url);
      setQr(undefined);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const savePhone = () => {
    const error = apply(setPhone(state, person.id, phoneInput), phoneInput.trim() ? "Celular salvo." : "Celular removido.");
    if (error) return sheet.setError(error);
    sheet.setError(undefined);
    setEditingPhone(false);
  };

  const savePix = () => {
    const error = apply(setPixKey(state, person.id, pixInput), pixInput.trim() ? "Chave Pix salva." : "Chave Pix removida.");
    if (error) return sheet.setError(error);
    sheet.setError(undefined);
    setEditingPix(false);
  };

  return (
    <Sheet open={sheet.open} onOpenChange={sheet.onOpenChange} title={person.name} submitLabel="" onSubmit={() => undefined} readOnly error={sheet.error}>
      <div className="grid justify-items-center gap-2">
        {isFund ? <PersonMark person={person} size="lg" /> : <Avatar person={person} size="xl" className="size-20 text-title1" />}
        <div className="flex flex-wrap justify-center gap-1.5">
          {isMe && <span className="rounded-full bg-tint-soft px-2.5 py-0.5 text-footnote font-semibold text-tint-text">Você</span>}
          {isFund && <span className="rounded-full bg-fill-3 px-2.5 py-0.5 text-footnote font-semibold">Caixinha da viagem</span>}
        </div>
        {summary && (
          <p className={cn("money font-rounded text-title1 font-bold", summary.balance > 0 && "text-credit", summary.balance < 0 && "text-debit")}>
            {signed(summary.balance)}
          </p>
        )}
        {summary && (
          <p className="-mt-1 text-subhead text-label-2">
            {summary.balance > 0 ? "a receber" : summary.balance < 0 ? (isFund ? "sobra para devolver" : "a pagar") : "em dia"}
          </p>
        )}
      </div>

      {summary && (
        <div className={groupBodyClass}>
          <InfoRow label={isFund ? "Pagou em despesas" : "Pagou em despesas"}>{brl(summary.paid)}</InfoRow>
          {!isFund && <InfoRow label="Cota nas despesas">{brl(summary.share)}</InfoRow>}
          <InfoRow label={isFund ? "Devolvido" : "Pagamentos feitos"}>{brl(summary.sent)}</InfoRow>
          <InfoRow label={isFund ? "Depósitos recebidos" : "Pagamentos recebidos"}>{brl(summary.received)}</InfoRow>
        </div>
      )}

      {transfers.length > 0 && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Para acertar</span>
          <ul className="surface overflow-hidden rounded-2xl">
            {transfers.map((transfer) => {
              const paying = transfer.from === person.id;
              return (
                <li key={`${transfer.from}-${transfer.to}`} className={cn(rowClass, "[--inset:1rem]")}>
                  <ArrowRight className={cn("size-4 shrink-0", paying ? "text-debit" : "rotate-180 text-credit")} aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-subhead">
                    {paying ? `Paga ${names.get(transfer.to)}` : `Recebe de ${names.get(transfer.from)}`}
                  </span>
                  <strong className="money text-subhead font-semibold">{brl(transfer.cents)}</strong>
                  <Button type="button" size="sm" variant="soft" onClick={() => openEditor({ kind: "pix", fromId: transfer.from, toId: transfer.to, cents: transfer.cents })}>
                    Pix
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {isFund && (
        <Button type="button" variant="soft" onClick={() => openEditor({ kind: "payment", toId: person.id })}>
          <PiggyBank />
          Registrar depósito
        </Button>
      )}

      {!isFund && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Chave Pix</span>
          {editingPix ? (
            <div className="flex gap-2">
              <Input
                value={pixInput}
                onChange={(event) => setPixInput(event.target.value)}
                placeholder="CPF, celular, e-mail ou chave aleatória"
                className={cn(groupInputClass, "flex-1")}
                aria-label="Chave Pix"
              />
              <Button type="button" onClick={savePix}>
                Salvar
              </Button>
            </div>
          ) : (
            <div className="surface flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2">
              <span className="min-w-0 flex-1">
                {person.pixKey ? (
                  <>
                    <span className="block text-caption1 text-label-2">{key ? pixKeyLabel[key.type] : "Chave"}</span>
                    <span className="block truncate text-subhead font-semibold">{person.pixKey}</span>
                  </>
                ) : (
                  <span className="text-subhead text-label-2">Nenhuma chave cadastrada</span>
                )}
              </span>
              {person.pixKey && <CopyButton text={person.pixKey} message="Chave Pix copiada." />}
              {canEditPix && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditingPix(true)}>
                  {person.pixKey ? "Alterar" : "Adicionar"}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {!isFund && (canEditPix || person.phone) && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Celular (WhatsApp)</span>
          {editingPhone ? (
            <div className="flex gap-2">
              <Input
                value={phoneInput}
                onChange={(event) => setPhoneInput(event.target.value)}
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(18) 99999-1234"
                className={cn(groupInputClass, "flex-1")}
                aria-label="Celular com DDD"
              />
              <Button type="button" onClick={savePhone}>
                Salvar
              </Button>
            </div>
          ) : (
            <div className="surface flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2">
              <span className="min-w-0 flex-1 text-subhead">
                {person.phone ? <span className="font-semibold">{formatPhone(person.phone)}</span> : <span className="text-label-2">Sem celular</span>}
              </span>
              {canEditPix && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditingPhone(true)}>
                  {person.phone ? "Alterar" : "Adicionar"}
                </Button>
              )}
            </div>
          )}
          <p className="px-4 text-footnote text-label-2">Usado só no lembrete do acerto, para abrir a conversa direto. Fica criptografado.</p>
        </div>
      )}

      {!isFund && isAdmin && cloud.enabled && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Link pessoal de {firstName(person.name)}</span>
          {trip.sync ? (
            <div className="surface grid gap-3 rounded-2xl p-4">
              <p className="text-footnote text-label-2">
                Quem abre este link entra como {firstName(person.name)}: acompanha a viagem, lança despesas e registra pagamentos. Não precisa criar conta.
              </p>
              {link ? (
                <>
                  <p className="rounded-lg bg-fill-4 px-3 py-2 font-mono text-caption1 break-all">{link}</p>
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={link} label="Copiar link" message="Link copiado." />
                    <ShareButton title={`RachaTrip · ${trip.name}`} text={`${firstName(person.name)}, este é o seu link da viagem “${trip.name}” no RachaTrip:`} url={link} />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={async () => setQr(qr ? undefined : await QRCode.toString(link, { type: "svg", margin: 1 }))}
                    >
                      <QrCode />
                      QR Code
                    </Button>
                  </div>
                  {qr && <div className="mx-auto w-48 rounded-2xl bg-white p-3 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Gerar um link novo para ${firstName(person.name)}? O link atual para de funcionar e quem entrou por ele perde o acesso.`)) {
                        void run(() => rotateParticipantLink(person.id));
                      }
                    }}
                    className="flex items-center gap-1.5 justify-self-start text-footnote font-semibold text-debit"
                  >
                    <RefreshCw className="size-3.5" />
                    Gerar novo link e desativar o atual
                  </button>
                </>
              ) : (
                <Button type="button" variant="soft" disabled={busy} onClick={() => run(() => participantLink(person.id))}>
                  <Link2 />
                  Mostrar link
                </Button>
              )}
            </div>
          ) : (
            <div className="surface grid gap-3 rounded-2xl p-4">
              <p className="text-footnote text-label-2">Para mandar um link a {firstName(person.name)}, primeiro compartilhe a viagem na nuvem.</p>
              <Button type="button" variant="soft" onClick={() => openEditor({ kind: "share" })}>
                Compartilhar viagem
              </Button>
            </div>
          )}
          {trip.sync && !isMe && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await setMyParticipant(trip.id, person.id);
                  toast.success(`Pronto: você é ${firstName(person.name)} nesta viagem.`);
                } catch (error) {
                  toast.error((error as Error).message);
                }
              }}
              className="flex items-center gap-1.5 justify-self-start px-4 text-footnote font-semibold text-tint-text"
            >
              <UserRoundCheck className="size-3.5" />
              Este sou eu
            </button>
          )}
        </div>
      )}

      {expenses.length > 0 && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Despesas ({expenses.length})</span>
          <ul className="surface overflow-hidden rounded-2xl">
            {expenses.map((expense) => {
              let share = 0;
              try {
                share = computeShares(expense).find((item) => item.id === person.id)?.cents ?? 0;
              } catch {
                share = 0;
              }
              return (
                <li key={expense.id} className={cn(rowClass, "p-0 [--inset:3.6rem]")}>
                  <button type="button" onClick={() => openEditor({ kind: "expense", expenseId: expense.id })} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4">
                    <CategoryIcon category={expense.category} size="sm" />
                    <span className="grid min-w-0 flex-1">
                      <strong className="truncate text-subhead font-semibold">{expense.description}</strong>
                      <span className="truncate text-caption1 text-label-2">
                        {eventDate(expense.date)} · {categories[expense.category].label}
                        {expense.payerId === person.id ? ` · pagou ${brl(expense.cents)}` : ""}
                      </span>
                    </span>
                    <span className="grid justify-items-end">
                      <strong className="money text-subhead font-semibold">{share ? brl(share) : "—"}</strong>
                      <span className="text-caption1 text-label-2">cota</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {payments.length > 0 && (
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Pagamentos</span>
          <ul className="surface overflow-hidden rounded-2xl">
            {payments.map((payment) => (
              <li key={payment.id} className={cn(rowClass, "p-0 [--inset:1rem]")}>
                <button type="button" onClick={() => openEditor({ kind: "payment", paymentId: payment.id })} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4">
                  <span className="min-w-0 flex-1 text-subhead">
                    {payment.fromId === person.id ? `Pagou ${names.get(payment.toId)}` : `Recebeu de ${names.get(payment.fromId)}`}
                    <span className="block text-caption1 text-label-2">
                      {eventDate(payment.date)} · {payment.status === "confirmed" ? "confirmado" : "aguardando confirmação"}
                    </span>
                  </span>
                  <strong className="money text-subhead font-semibold">{brl(payment.cents)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isAdmin && (
        <Button type="button" variant="secondary" onClick={() => openEditor({ kind: "person", personId: person.id })}>
          Editar nome{!personIsUsed(trip, person.id) ? " ou excluir" : ""}
        </Button>
      )}
    </Sheet>
  );
}
