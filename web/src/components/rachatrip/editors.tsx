"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { categories, categoryKeys } from "@/lib/demo";
import { parseAmount, splitEqually } from "@/lib/finance";
import { brl, decimalInput, localToday, shortNames, shortTripDates } from "@/lib/format";
import {
  createTrip,
  deleteExpense,
  deletePerson,
  personIsUsed,
  saveExpense,
  savePerson,
  selectTrip,
  updateTrip,
} from "@/lib/trip-actions";
import type { CategoryKey, Expense, Participant, Trip } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { CategoryIcon } from "./category-icon";
import { useRachaTrip, type Editor } from "./provider";
import { Field, groupInputClass, Sheet } from "./sheet";
import { TripArt } from "./trip-art";
import { TripCover } from "./trip-cover";

/** Abre o formulário certo para o estado `editor` do provedor. */
export function Editors() {
  const { editor, trip } = useRachaTrip();
  if (!editor) return null;
  const key = JSON.stringify(editor);
  switch (editor.kind) {
    case "trip":
      return <TripEditor key={key} existing={editor.tripId ? trip : undefined} />;
    case "person":
      return (
        <PersonEditor
          key={key}
          person={trip.participants.find((person) => person.id === editor.personId)}
          continueExpense={editor.continueExpense}
        />
      );
    case "expense": {
      if (!trip.participants.length) return <PersonEditor key="person-first" continueExpense />;
      return <ExpenseEditor key={key} expense={trip.expenses.find((expense) => expense.id === editor.expenseId)} />;
    }
    case "delete-expense":
    case "delete-person":
      return <ConfirmDeletion key={key} editor={editor} />;
    case "trips":
      return <TripsSheet key={key} />;
  }
}

function useSheetState() {
  const { closeEditor } = useRachaTrip();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string>();
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setTimeout(closeEditor, 260);
  };
  return { open, onOpenChange, error, setError, close: () => onOpenChange(false) };
}

function TripEditor({ existing }: { existing?: Trip }) {
  const { state, apply } = useRachaTrip();
  const router = useRouter();
  const sheet = useSheetState();
  const [name, setName] = useState(existing?.name ?? "");
  const [destination, setDestination] = useState(existing?.destination ?? "");
  const [startDate, setStartDate] = useState(existing?.startDate ?? "");
  const [endDate, setEndDate] = useState(existing?.endDate ?? "");
  const preview = { id: existing?.id ?? "nova-viagem", name: name || "Nova viagem", destination, demo: existing?.demo };

  const submit = () => {
    const input = { name, destination, startDate, endDate };
    const result = existing ? updateTrip(state, input) : createTrip(state, input);
    const error = apply(result, existing ? "Viagem atualizada." : "Viagem criada.");
    if (error) return sheet.setError(error);
    sheet.close();
    if (!existing) router.push("/");
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title={existing ? "Editar viagem" : "Nova viagem"}
      submitLabel={existing ? "Salvar alterações" : "Criar viagem"}
      onSubmit={submit}
      error={sheet.error}
    >
      <div className="relative h-36 overflow-hidden rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.35)]">
        {existing?.demo ? <TripCover trip={preview} className="size-full" sizes="36rem" /> : <TripArt trip={preview} />}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.5),transparent_60%)]" />
        <div className="absolute right-4 bottom-3 left-4 text-white">
          <p className="truncate text-title2 font-bold [text-shadow:0_1px_10px_rgb(0_0_0/0.3)]">{name || "Nova viagem"}</p>
          <p className="truncate text-footnote font-medium text-white/90">
            {[destination, shortTripDates({ startDate, endDate })].filter(Boolean).join(" · ") || "O cartão-postal muda com o destino"}
          </p>
        </div>
      </div>
      <Field label="Nome da viagem" htmlFor="trip-name">
        <Input
          id="trip-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          placeholder="Ex.: Fim de semana na serra"
          autoFocus
          required
          className={groupInputClass}
        />
      </Field>
      <Field label="Destino (opcional)" htmlFor="trip-destination">
        <Input
          id="trip-destination"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          maxLength={65}
          placeholder="Ex.: São Bento do Sapucaí, SP"
          className={groupInputClass}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Início (opcional)" htmlFor="trip-start">
          <Input id="trip-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={groupInputClass} />
        </Field>
        <Field label="Fim (opcional)" htmlFor="trip-end">
          <Input id="trip-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className={groupInputClass} />
        </Field>
      </div>
    </Sheet>
  );
}

function PersonEditor({ person, continueExpense = false }: { person?: Participant; continueExpense?: boolean }) {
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
        <Avatar person={{ name: name.trim() || "?", color: person?.color ?? trip.participants.length % 6 }} size="xl" className="size-20 text-title1" />
      </div>
      <Field label="Nome do participante" htmlFor="person-name">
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

function ExpenseEditor({ expense }: { expense?: Expense }) {
  const { state, trip, report, apply, openEditor } = useRachaTrip();
  const sheet = useSheetState();
  const [description, setDescription] = useState(expense?.description ?? "");
  const [amount, setAmount] = useState(expense ? decimalInput(expense.cents) : "");
  const [date, setDate] = useState(expense?.date ?? localToday());
  const [dateValid, setDateValid] = useState(true);
  const [category, setCategory] = useState<CategoryKey>(expense?.category ?? "lodging");
  const [payerId, setPayerId] = useState(expense?.payerId ?? trip.participants[0].id);
  const [included, setIncluded] = useState<string[]>(expense?.participantIds ?? trip.participants.map((person) => person.id));

  const ordered = trip.participants.map((person) => person.id).filter((id) => included.includes(id));
  const cents = parseAmount(amount);
  const preview = new Map(cents !== null && ordered.length ? splitEqually(cents, ordered).map((share) => [share.id, share.cents]) : []);
  const allSelected = included.length === trip.participants.length;
  const names = shortNames(trip.participants);

  const submit = () => {
    const result = saveExpense(
      state,
      { description, amount, date, dateValid, category, payerId, participantIds: included },
      report.total,
      expense?.id,
    );
    const error = apply(result, expense ? "Despesa atualizada." : "Despesa registrada.");
    if (error) return sheet.setError(error);
    sheet.close();
  };

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title={expense ? "Editar despesa" : "Nova despesa"}
      submitLabel={expense ? "Salvar alterações" : "Salvar despesa"}
      onSubmit={submit}
      error={sheet.error}
      footerStart={
        expense ? (
          <Button type="button" variant="destructive" onClick={() => openEditor({ kind: "delete-expense", expenseId: expense.id })}>
            <Trash2 />
            Excluir
          </Button>
        ) : undefined
      }
    >
      {/* Valor em destaque, como no Apple Cash */}
      <label className="surface grid justify-items-center gap-1 rounded-2xl px-4 pt-4 pb-3">
        <span className="text-footnote font-semibold text-label-2">Valor (R$)</span>
        <span className="flex items-baseline gap-1.5 font-rounded">
          <span className="text-title2 font-semibold text-label-2">R$</span>
          <input
            name="amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            required
            aria-label="Valor em reais"
            size={Math.max(4, (amount || "0,00").length)}
            className="money w-auto max-w-[11ch] min-w-[3ch] bg-transparent text-left text-[2.75rem] leading-tight font-bold outline-none [field-sizing:content] placeholder:text-label-4"
          />
        </span>
        <span className="h-5 text-footnote text-label-2" aria-live="polite">
          {cents !== null && ordered.length > 0
            ? `${brl(Math.floor(cents / ordered.length))}${cents % ordered.length ? "+" : ""} por pessoa`
            : "Use vírgula para os centavos"}
        </span>
      </label>

      <Field label="Descrição" htmlFor="expense-description">
        <Input
          id="expense-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={100}
          placeholder="Ex.: Almoço em grupo"
          autoFocus={!expense}
          required
          className={groupInputClass}
        />
      </Field>

      <Field label="Categoria">
        <div role="radiogroup" aria-label="Categoria" className="grid grid-cols-3 gap-2 md:grid-cols-6">
          {categoryKeys.map((key) => (
            <label
              key={key}
              className={cn(
                "pressable surface relative grid cursor-pointer justify-items-center gap-1.5 rounded-xl px-0.5 pt-3 pb-2 text-caption1 font-semibold transition-shadow has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tint",
                category === key && "shadow-[0_0_0_2px_var(--tint),var(--card-shadow)]",
              )}
            >
              <input type="radio" name="category" value={key} checked={category === key} onChange={() => setCategory(key)} className="sr-only" />
              <CategoryIcon category={key} />
              <span className="max-w-full truncate">{categories[key].label}</span>
            </label>
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_11rem] sm:gap-3">
        <Field label="Quem pagou">
          <div role="radiogroup" aria-label="Quem pagou" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">
            {trip.participants.map((person) => (
              <label
                key={person.id}
                className={cn(
                  "pressable surface flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full pr-3.5 pl-1.5 text-subhead font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tint",
                  payerId === person.id && "bg-tint-soft shadow-[0_0_0_2px_var(--tint)] text-tint-text",
                )}
              >
                <input type="radio" name="payer" value={person.id} checked={payerId === person.id} onChange={() => setPayerId(person.id)} className="sr-only" />
                <Avatar person={person} size="sm" />
                {names.get(person.id)}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Data" htmlFor="expense-date">
          <Input
            id="expense-date"
            type="date"
            value={date}
            required
            onChange={(event) => {
              setDate(event.target.value);
              setDateValid(event.target.validity.valid);
            }}
            className={groupInputClass}
          />
        </Field>
      </div>

      <fieldset className="grid min-w-0 gap-1.5">
        <div className="flex items-center justify-between gap-2 px-4">
          <legend className="text-footnote font-semibold text-label-2">Quem participa do rateio</legend>
          <button
            type="button"
            onClick={() => setIncluded(allSelected ? [] : trip.participants.map((person) => person.id))}
            className="-my-2 shrink-0 rounded-md px-1 py-2 text-footnote font-semibold whitespace-nowrap text-tint-text hover:underline"
          >
            {allSelected ? "Desmarcar todas" : "Selecionar todas"}
          </button>
        </div>
        <ul className="surface overflow-hidden rounded-2xl">
          {trip.participants.map((person) => {
            const checked = included.includes(person.id);
            const inputId = `share-${person.id}`;
            return (
              <li
                key={person.id}
                className="relative after:absolute after:right-0 after:bottom-0 after:left-[3.75rem] after:h-px after:scale-y-50 after:bg-separator last:after:hidden"
              >
                <label htmlFor={inputId} className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-fill-4">
                  <Avatar person={person} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-body">{person.name}</span>
                  <span className={cn("money text-subhead font-semibold transition-opacity", checked ? "text-label-2" : "opacity-0")}>
                    {preview.has(person.id) ? brl(preview.get(person.id)!) : ""}
                  </span>
                  <Checkbox
                    id={inputId}
                    checked={checked}
                    onCheckedChange={(value) =>
                      setIncluded((current) => (value ? [...current, person.id] : current.filter((id) => id !== person.id)))
                    }
                  />
                </label>
              </li>
            );
          })}
        </ul>
        <p className="px-4 text-footnote text-label-2" aria-live="polite">
          {included.length} de {trip.participants.length} selecionadas
        </p>
      </fieldset>
    </Sheet>
  );
}

function ConfirmDeletion({ editor }: { editor: Extract<Editor, { kind: "delete-expense" | "delete-person" }> }) {
  const { state, trip, apply, closeEditor } = useRachaTrip();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string>();
  const isExpense = editor.kind === "delete-expense";
  const record = isExpense
    ? trip.expenses.find((expense) => expense.id === editor.expenseId)
    : trip.participants.find((person) => person.id === editor.personId);
  if (!record) return null;
  const label = "description" in record ? record.description : record.name;

  const close = () => {
    setOpen(false);
    setTimeout(closeEditor, 200);
  };
  const confirm = () => {
    const result = isExpense ? deleteExpense(state, record.id) : deletePerson(state, record.id);
    const message = apply(result, isExpense ? "Despesa excluída." : "Participante excluído.");
    if (message) return setError(message);
    close();
  };

  // Alerta no estilo do iOS: título, mensagem e botões separados por linhas finas.
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="w-[17.5rem] max-w-[calc(100%-3rem)] gap-0 overflow-hidden rounded-[1.6rem] bg-elevated p-0 text-center sm:max-w-[19rem]">
        <div className="px-5 pt-5 pb-4">
          <DialogTitle className="text-headline font-semibold">{isExpense ? "Excluir despesa?" : "Excluir participante?"}</DialogTitle>
          <DialogDescription className="mt-1.5 text-footnote text-label-2 [overflow-wrap:anywhere]">
            Excluir <strong className="font-semibold text-label">{label}</strong> desta viagem? Essa ação não pode ser desfeita.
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

/** Lista de viagens no celular (a barra lateral cumpre esse papel no computador). */
function TripsSheet() {
  const { state, trip, apply, openEditor, closeEditor, savedLocally } = useRachaTrip();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) setTimeout(closeEditor, 260);
  };
  return (
    <Drawer open={open} onOpenChange={change}>
      <DrawerContent>
        <div className="px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          <DrawerTitle className="px-1 text-title2 font-bold">Minhas viagens</DrawerTitle>
          <DrawerDescription className="mb-4 px-1 text-footnote text-label-2">
            {savedLocally ? "Dados salvos neste navegador" : "Armazenamento local indisponível"}
          </DrawerDescription>
          <ul className="-m-1 grid max-h-[55dvh] gap-2 overflow-y-auto p-1">
            {state.trips.map((item) => {
              const active = item.id === trip.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      apply({ state: selectTrip(state, item.id) });
                      router.push("/");
                      change(false);
                    }}
                    className={cn("pressable surface flex w-full items-center gap-3 rounded-2xl p-2 pr-4 text-left", active && "shadow-[0_0_0_2px_var(--tint)]")}
                  >
                    <TripCover trip={item} detail={false} className="h-14 w-20 shrink-0 rounded-xl" sizes="80px" />
                    <span className="grid min-w-0 flex-1">
                      <strong className="truncate text-body font-semibold">{item.name}</strong>
                      <span className="truncate text-footnote text-label-2">
                        {item.demo ? "Demonstração" : [item.destination, shortTripDates(item)].filter(Boolean).join(" · ") || "Sem datas"}
                      </span>
                    </span>
                    {active && <Check className="size-5 text-tint-text" strokeWidth={2.6} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <Button variant="soft" className="mt-4 w-full" onClick={() => openEditor({ kind: "trip" })}>
            <Plus strokeWidth={2.5} />
            Nova viagem
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
