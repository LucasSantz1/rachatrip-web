"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { categories, categoryKeys } from "@/lib/demo";
import { decimalInput, shortTripDates } from "@/lib/format";
import { createTrip, updateTrip } from "@/lib/trip-actions";
import type { CategoryKey, Trip } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "../category-icon";
import { useRachaTrip } from "../provider";
import { Field, groupInputClass, Sheet } from "../sheet";
import { TripArt } from "../trip-art";
import { TripCover } from "../trip-cover";
import { useSheetState } from "./shared";

export function TripEditor({ existing }: { existing?: Trip }) {
  const { state, apply } = useRachaTrip();
  const router = useRouter();
  const sheet = useSheetState();
  const [name, setName] = useState(existing?.name ?? "");
  const [destination, setDestination] = useState(existing?.destination ?? "");
  const [startDate, setStartDate] = useState(existing?.startDate ?? "");
  const [endDate, setEndDate] = useState(existing?.endDate ?? "");
  const [budget, setBudget] = useState(existing?.budgetCents ? decimalInput(existing.budgetCents) : "");
  const [categoryBudgets, setCategoryBudgets] = useState<Partial<Record<CategoryKey, string>>>(() =>
    Object.fromEntries(Object.entries(existing?.categoryBudgets ?? {}).map(([key, cents]) => [key, decimalInput(cents ?? 0)])),
  );
  const [showCategories, setShowCategories] = useState(Object.keys(existing?.categoryBudgets ?? {}).length > 0);
  const preview = { id: existing?.id ?? "nova-viagem", name: name || "Nova viagem", destination, demo: existing?.demo };

  const submit = () => {
    const input = { name, destination, startDate, endDate, budget, categoryBudgets };
    const result = existing ? updateTrip(state, input) : createTrip(state, input);
    const error = apply(result, existing ? "Viagem atualizada." : "Viagem criada.");
    if (error) return sheet.setError(error);
    sheet.close();
    if (!existing) router.push("/app/");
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
          autoFocus={!existing}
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
      <Field label="Orçamento total (opcional)" htmlFor="trip-budget" hint="O resumo mostra quanto do orçamento já foi usado.">
        <Input
          id="trip-budget"
          value={budget}
          onChange={(event) => setBudget(event.target.value)}
          inputMode="decimal"
          placeholder="Ex.: 3.000,00"
          className={groupInputClass}
        />
      </Field>
      <div className="grid gap-1.5">
        <button
          type="button"
          onClick={() => setShowCategories((value) => !value)}
          aria-expanded={showCategories}
          className="flex items-center justify-between rounded-lg px-4 py-1 text-footnote font-semibold text-tint-text"
        >
          Orçamento por categoria
          <ChevronDown className={cn("size-4 transition-transform", showCategories && "rotate-180")} />
        </button>
        {showCategories && (
          <ul className="surface overflow-hidden rounded-2xl">
            {categoryKeys.map((key) => (
              <li
                key={key}
                className="relative flex min-h-13 items-center gap-3 px-4 py-1.5 after:absolute after:right-0 after:bottom-0 after:left-[3.6rem] after:h-px after:scale-y-50 after:bg-separator last:after:hidden"
              >
                <CategoryIcon category={key} size="sm" />
                <label htmlFor={`budget-${key}`} className="flex-1 text-body">
                  {categories[key].label}
                </label>
                <span className="flex items-center gap-1 rounded-lg bg-fill-4 px-2">
                  <span className="text-footnote text-label-2">R$</span>
                  <input
                    id={`budget-${key}`}
                    value={categoryBudgets[key] ?? ""}
                    onChange={(event) => setCategoryBudgets((current) => ({ ...current, [key]: event.target.value }))}
                    inputMode="decimal"
                    placeholder="—"
                    className="money h-9 w-24 bg-transparent text-right text-subhead font-semibold outline-none"
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
