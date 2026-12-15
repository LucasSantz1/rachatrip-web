"use client";

import { Lock, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { budgetAlert } from "@/lib/budget";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { convertToCents, currencies, currencyInfo, fetchRate, formatForeign, normalizeRate, parseForeignAmount } from "@/lib/currency";
import { categories, categoryKeys } from "@/lib/demo";
import { computeShares, parseAmount, type SplitMode } from "@/lib/finance";
import { brl, decimalInput, localToday } from "@/lib/format";
import { peopleOf, saveExpense } from "@/lib/trip-actions";
import type { CategoryKey, Expense } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "../category-icon";
import { useRachaTrip } from "../provider";
import { Field, groupInputClass, Sheet } from "../sheet";
import { ReceiptScanButton } from "./scan";
import { persistReceipts, ReceiptsField, type DraftReceipt } from "./receipts";
import { PersonChoice, PersonMark, useSheetState } from "./shared";

const modes: { key: SplitMode; label: string; hint: string }[] = [
  { key: "equal", label: "Igual", hint: "Todos pagam a mesma parte." },
  { key: "amounts", label: "Valores", hint: "Informe quanto cada pessoa consumiu." },
  { key: "percent", label: "%", hint: "Informe a porcentagem de cada pessoa." },
  { key: "weights", label: "Pesos", hint: "Peso 2 paga o dobro de peso 1. Criança pode ser 1 e adulto 2." },
];

function initialSplitInputs(expense?: Expense): Record<string, string> {
  if (!expense?.splitMode || expense.splitMode === "equal" || !expense.splitValues) return {};
  return Object.fromEntries(
    expense.participantIds.map((id, index) => {
      const value = expense.splitValues![index] ?? 0;
      if (expense.splitMode === "amounts") return [id, decimalInput(value)];
      if (expense.splitMode === "percent") return [id, (value / 100).toFixed(2).replace(".", ",").replace(/,00$/, "")];
      return [id, String(value)];
    }),
  );
}

export function ExpenseEditor({ expense }: { expense?: Expense }) {
  const { state, trip, report, apply, openEditor, canEdit, me, cloud } = useRachaTrip();
  const sheet = useSheetState();
  const readOnly = Boolean(expense && !canEdit(expense));
  const people = peopleOf(trip);
  const payers = trip.participants;

  const [description, setDescription] = useState(expense?.description ?? "");
  const [currency, setCurrency] = useState(expense?.currency ?? "BRL");
  const [amount, setAmount] = useState(() => {
    if (!expense) return "";
    if (expense.currency && expense.originalAmount) {
      const { digits } = currencyInfo(expense.currency);
      return (expense.originalAmount / 10 ** digits).toFixed(digits).replace(".", ",");
    }
    return decimalInput(expense.cents);
  });
  const [rate, setRate] = useState((expense?.rate ?? "").replace(".", ","));
  const [rateBusy, setRateBusy] = useState(false);
  const [date, setDate] = useState(expense?.date ?? localToday());
  const [dateValid, setDateValid] = useState(true);
  const [category, setCategory] = useState<CategoryKey>(expense?.category ?? "lodging");
  const [payerId, setPayerId] = useState(expense?.payerId ?? me?.id ?? people[0]?.id ?? payers[0].id);
  const [included, setIncluded] = useState<string[]>(expense?.participantIds ?? people.map((person) => person.id));
  const [splitMode, setSplitMode] = useState<SplitMode>(expense?.splitMode ?? "equal");
  const [splitInputs, setSplitInputs] = useState<Record<string, string>>(() => initialSplitInputs(expense));
  const [drafts, setDrafts] = useState<DraftReceipt[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);

  const foreign = currency !== "BRL";
  const info = currencyInfo(currency);
  const ordered = trip.participants.map((person) => person.id).filter((id) => included.includes(id));
  const originalMinor = foreign ? parseForeignAmount(amount, currency) : null;
  const normalizedRate = foreign ? normalizeRate(rate) : null;
  const cents = foreign
    ? originalMinor && normalizedRate
      ? convertToCents(originalMinor, currency, normalizedRate)
      : null
    : parseAmount(amount);
  const allSelected = people.every((person) => included.includes(person.id));
  const existing = (trip.attachments ?? []).filter((attachment) => expense && attachment.expenseId === expense.id);

  let preview = new Map<string, number>();
  let splitHint = "";
  if (cents && ordered.length) {
    try {
      if (splitMode === "equal") {
        preview = new Map(computeShares({ cents, participantIds: ordered }).map((share) => [share.id, share.cents]));
      } else if (splitMode === "amounts") {
        const sum = ordered.reduce((acc, id) => acc + (parseAmount(splitInputs[id] ?? "") ?? 0), 0);
        splitHint = sum === cents ? "Os valores fecham com o total." : sum < cents ? `Faltam ${brl(cents - sum)}.` : `Passou ${brl(sum - cents)}.`;
      } else if (splitMode === "percent") {
        const sum = ordered.reduce((acc, id) => acc + Number((splitInputs[id] ?? "0").replace(",", ".") || 0), 0);
        splitHint = Math.abs(sum - 100) < 0.005 ? "Soma 100%." : `Soma ${sum.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% — precisa dar 100%.`;
        if (Math.abs(sum - 100) < 0.005) {
          const values = ordered.map((id) => Math.round(Number((splitInputs[id] ?? "0").replace(",", ".") || 0) * 100));
          preview = new Map(computeShares({ cents, participantIds: ordered, splitMode: "percent", splitValues: values }).map((share) => [share.id, share.cents]));
        }
      } else {
        const values = ordered.map((id) => Number(splitInputs[id] || 0));
        if (values.every((value) => Number.isInteger(value) && value >= 0) && values.some((value) => value > 0)) {
          preview = new Map(computeShares({ cents, participantIds: ordered, splitMode: "weights", splitValues: values }).map((share) => [share.id, share.cents]));
        }
      }
    } catch {
      preview = new Map();
    }
  }

  const changeMode = (mode: SplitMode) => {
    setSplitMode(mode);
    if (mode === "weights") setSplitInputs(Object.fromEntries(ordered.map((id) => [id, splitInputs[id] && /^\d+$/.test(splitInputs[id]) ? splitInputs[id] : "1"])));
    else if (mode !== "equal") setSplitInputs({});
  };

  const loadRate = async (code = currency) => {
    if (code === "BRL") return;
    setRateBusy(true);
    const value = await fetchRate(code);
    setRateBusy(false);
    if (value) setRate(value.replace(".", ","));
    else sheet.setError("Não consegui buscar a cotação agora. Digite a cotação à mão.");
  };

  const submit = async () => {
    const result = saveExpense(
      state,
      { description, amount, date, dateValid, category, payerId, participantIds: included, currency, rate, splitMode, splitInputs },
      report.total,
      expense?.id,
    );
    const error = apply(result, expense ? "Despesa atualizada." : "Despesa registrada.");
    if (error) return sheet.setError(error);
    const after = result.state?.trips.find((item) => item.id === trip.id);
    const alert = after ? budgetAlert(trip, after, category) : null;
    if (alert) (alert.tone === "warning" ? toast.warning : toast)(alert.message, { duration: 6000 });
    await persistReceipts({ expenseId: result.id }, drafts, removed);
    sheet.close();
  };

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={sheet.onOpenChange}
      title={readOnly ? "Despesa" : expense ? "Editar despesa" : "Nova despesa"}
      description={readOnly ? "Só quem lançou ou um administrador pode editar." : undefined}
      submitLabel={expense ? "Salvar alterações" : "Salvar despesa"}
      onSubmit={submit}
      error={sheet.error}
      readOnly={readOnly}
      footerStart={
        expense && !readOnly ? (
          <Button type="button" variant="destructive" onClick={() => openEditor({ kind: "delete-expense", expenseId: expense.id })}>
            <Trash2 />
            Excluir
          </Button>
        ) : undefined
      }
    >
      {readOnly && (
        <p className="flex items-center gap-2 rounded-xl bg-fill-4 px-4 py-3 text-footnote text-label-2">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          Você pode ver os detalhes. Para corrigir algo, fale com quem lançou ou com um administrador.
        </p>
      )}

      {/* Valor em destaque, como no Apple Cash */}
      <div className="surface grid justify-items-center gap-1 rounded-2xl px-4 pt-3 pb-3">
        <div className="flex items-center gap-2">
          <label htmlFor="expense-currency" className="text-footnote font-semibold text-label-2">
            Moeda
          </label>
          <select
            id="expense-currency"
            value={currency}
            disabled={readOnly}
            onChange={(event) => {
              setCurrency(event.target.value);
              setRate("");
              if (event.target.value !== "BRL" && cloud.enabled) void loadRate(event.target.value);
            }}
            className="h-7 rounded-full bg-fill-3 px-2.5 text-footnote font-semibold outline-none"
          >
            {currencies.map((item) => (
              <option key={item.code} value={item.code}>
                {item.code} · {item.label}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-baseline gap-1.5 font-rounded">
          <span className="text-title2 font-semibold text-label-2">{info.symbol}</span>
          <input
            name="amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder={info.digits ? "0,00" : "0"}
            required
            readOnly={readOnly}
            aria-label={`Valor em ${info.label}`}
            size={Math.max(4, (amount || "0,00").length)}
            className="money w-auto max-w-[11ch] min-w-[3ch] bg-transparent text-left text-[2.75rem] leading-tight font-bold outline-none [field-sizing:content] placeholder:text-label-4"
          />
        </label>
        {foreign && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-footnote text-label-2">
            <label htmlFor="expense-rate">1 {currency} =</label>
            <span className="flex items-center gap-1 rounded-full bg-fill-3 pr-1 pl-2.5">
              R$
              <input
                id="expense-rate"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
                inputMode="decimal"
                placeholder="5,40"
                readOnly={readOnly}
                className="money h-7 w-20 bg-transparent font-semibold text-label outline-none"
              />
            </span>
            {!readOnly && (
              <button type="button" onClick={() => loadRate()} className="flex items-center gap-1 font-semibold text-tint-text" disabled={rateBusy}>
                <RefreshCw className={cn("size-3.5", rateBusy && "animate-spin")} />
                Cotação de hoje
              </button>
            )}
          </div>
        )}
        <span className="min-h-5 text-footnote text-label-2" aria-live="polite">
          {foreign && cents
            ? `${originalMinor ? formatForeign(originalMinor, currency) : ""} = ${brl(cents)}`
            : cents && ordered.length && splitMode === "equal"
              ? `${brl(Math.floor(cents / ordered.length))}${cents % ordered.length ? "+" : ""} por pessoa`
              : foreign
                ? "Informe o valor e a cotação"
                : "Use vírgula para os centavos"}
        </span>
      </div>

      <Field label="Descrição" htmlFor="expense-description">
        <Input
          id="expense-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={100}
          placeholder="Ex.: Almoço em grupo"
          autoFocus={!expense}
          readOnly={readOnly}
          required
          className={groupInputClass}
        />
      </Field>

      {!readOnly && !expense && (
        <ReceiptScanButton
          onResult={(scan) => {
            if (scan.description && !description) setDescription(scan.description);
            if (scan.amount) {
              setCurrency("BRL");
              setAmount(decimalInput(scan.amount));
            }
            if (scan.date) setDate(scan.date);
            if (scan.category) setCategory(scan.category);
          }}
          onFile={(draft) => setDrafts((current) => [...current, draft])}
        />
      )}

      <Field label="Categoria">
        <div role="radiogroup" aria-label="Categoria" className="grid grid-cols-3 gap-2 md:grid-cols-6">
          {categoryKeys.map((key) => (
            <label
              key={key}
              className={cn(
                "pressable surface relative grid cursor-pointer justify-items-center gap-1.5 rounded-xl px-0.5 pt-3 pb-2 text-caption1 font-semibold transition-shadow has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tint",
                category === key && "shadow-[0_0_0_2px_var(--tint),var(--card-shadow)]",
                readOnly && "pointer-events-none",
              )}
            >
              <input type="radio" name="category" value={key} checked={category === key} onChange={() => setCategory(key)} className="sr-only" disabled={readOnly} />
              <CategoryIcon category={key} />
              <span className="max-w-full truncate">{categories[key].label}</span>
            </label>
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_11rem] sm:gap-3">
        <Field label="Quem pagou">
          <PersonChoice label="Quem pagou" name="payer" people={payers} value={payerId} onChange={setPayerId} disabled={readOnly} />
        </Field>
        <Field label="Data" htmlFor="expense-date">
          <Input
            id="expense-date"
            type="date"
            value={date}
            required
            readOnly={readOnly}
            onChange={(event) => {
              setDate(event.target.value);
              setDateValid(event.target.validity.valid);
            }}
            className={groupInputClass}
          />
        </Field>
      </div>

      <fieldset className="grid min-w-0 gap-1.5" disabled={readOnly}>
        <div className="flex items-center justify-between gap-2 px-4">
          <legend className="text-footnote font-semibold text-label-2">Quem participa do rateio</legend>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setIncluded(allSelected ? [] : people.map((person) => person.id))}
              className="-my-2 shrink-0 rounded-md px-1 py-2 text-footnote font-semibold whitespace-nowrap text-tint-text hover:underline"
            >
              {allSelected ? "Desmarcar todas" : "Selecionar todas"}
            </button>
          )}
        </div>
        <div role="radiogroup" aria-label="Como dividir" className="grid grid-cols-4 gap-1 rounded-xl bg-fill-3 p-1">
          {modes.map((mode) => (
            <button
              key={mode.key}
              type="button"
              role="radio"
              aria-checked={splitMode === mode.key}
              onClick={() => changeMode(mode.key)}
              className={cn(
                "h-8 rounded-lg text-footnote font-semibold transition-[background-color,box-shadow]",
                splitMode === mode.key ? "bg-elevated shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)]" : "text-label-2",
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>
        <p className="px-4 text-footnote text-label-2">{modes.find((mode) => mode.key === splitMode)!.hint}</p>
        <ul className="surface overflow-hidden rounded-2xl">
          {people.map((person) => {
            const checked = included.includes(person.id);
            const inputId = `share-${person.id}`;
            return (
              <li
                key={person.id}
                className="relative after:absolute after:right-0 after:bottom-0 after:left-[3.75rem] after:h-px after:scale-y-50 after:bg-separator last:after:hidden"
              >
                <div className="flex min-h-14 items-center gap-3 px-4 py-2">
                  <label htmlFor={inputId} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <PersonMark person={person} />
                    <span className="min-w-0 flex-1 truncate text-body">{person.name}</span>
                  </label>
                  {splitMode !== "equal" && checked ? (
                    <span className="flex items-center gap-1 rounded-lg bg-fill-4 px-2">
                      {splitMode === "amounts" && <span className="text-footnote text-label-2">R$</span>}
                      <input
                        value={splitInputs[person.id] ?? ""}
                        onChange={(event) => setSplitInputs((current) => ({ ...current, [person.id]: event.target.value }))}
                        inputMode={splitMode === "weights" ? "numeric" : "decimal"}
                        placeholder={splitMode === "amounts" ? "0,00" : splitMode === "percent" ? "0" : "1"}
                        aria-label={`${modes.find((mode) => mode.key === splitMode)!.label} de ${person.name}`}
                        className="money h-9 w-16 bg-transparent text-right text-subhead font-semibold outline-none"
                      />
                      {splitMode === "percent" && <span className="text-footnote text-label-2">%</span>}
                    </span>
                  ) : null}
                  <span className={cn("money min-w-16 text-right text-subhead font-semibold transition-opacity", checked && preview.has(person.id) ? "text-label-2" : "opacity-0")}>
                    {preview.has(person.id) ? brl(preview.get(person.id)!) : ""}
                  </span>
                  <Checkbox
                    id={inputId}
                    checked={checked}
                    disabled={readOnly}
                    onCheckedChange={(value) =>
                      setIncluded((current) => (value ? [...current, person.id] : current.filter((id) => id !== person.id)))
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="px-4 text-footnote text-label-2" aria-live="polite">
          {included.length} de {people.length} selecionadas{splitHint ? ` · ${splitHint}` : ""}
        </p>
      </fieldset>

      <ReceiptsField existing={existing} drafts={drafts} setDrafts={setDrafts} removed={removed} setRemoved={setRemoved} readOnly={readOnly} />
    </Sheet>
  );
}
