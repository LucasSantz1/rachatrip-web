"use client";

import { ArrowRight } from "lucide-react";
import { useId, type ReactNode } from "react";
import { categories } from "@/lib/demo";
import type { PersonSummary, Transfer } from "@/lib/finance";
import { brl, initials, shortNames, signed } from "@/lib/format";
import type { CategoryKey, Participant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, avatarColor } from "./avatar";
import { CategoryIcon, categoryColor } from "./category-icon";
import { rowClass } from "./ui";

const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });

/** Barra segmentada no estilo do "Armazenamento do iPhone". */
export function CategoryBar({
  entries,
  total,
  className,
}: {
  entries: [CategoryKey, number][];
  total: number;
  className?: string;
}) {
  return (
    <div
      className={cn("flex h-3 w-full gap-[3px] overflow-hidden rounded-full bg-fill-4", className)}
      role="img"
      aria-label={entries.map(([key, cents]) => `${categories[key].label}: ${brl(cents)}`).join("; ")}
    >
      {entries.map(([key, cents]) => (
        <span
          key={key}
          className="h-full min-w-1.5 first:rounded-l-full last:rounded-r-full"
          style={{ flexGrow: cents / Math.max(total, 1), background: categoryColor(key) }}
        />
      ))}
    </div>
  );
}

export function sortedCategories(map: Map<string, number>) {
  return ([...map] as [CategoryKey, number][]).sort((left, right) => right[1] - left[1]);
}

export function CategoryBreakdown({ map, total }: { map: Map<string, number>; total: number }) {
  const entries = sortedCategories(map);
  return (
    <div>
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-footnote font-semibold text-label-2">Total gasto</span>
          <span className="text-footnote text-label-2">{entries.length} categorias</span>
        </div>
        <p className="money mt-0.5 mb-3 font-rounded text-title1 font-bold">{brl(total)}</p>
        <CategoryBar entries={entries} total={total} />
      </div>
      <ul>
        {entries.map(([key, cents]) => (
          <li key={key} className={cn(rowClass, "min-h-12 [--inset:3.6rem]")}>
            <CategoryIcon category={key} size="sm" />
            <span className="flex-1 text-subhead font-medium">{categories[key].label}</span>
            <span className="text-footnote text-label-2">{percent.format(cents / Math.max(total, 1))}</span>
            <strong className="money w-24 text-right text-subhead font-semibold">{brl(cents)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Saldos como barras divergentes: à direita quem recebe, à esquerda quem paga. */
export function BalanceChart({ people, detailed = false }: { people: PersonSummary<Participant>[]; detailed?: boolean }) {
  const max = Math.max(1, ...people.map((person) => Math.abs(person.balance)));
  return (
    <ul>
      {people.map((person) => {
        const width = (Math.abs(person.balance) / max) * 50;
        const tone = person.balance > 0 ? "credit" : person.balance < 0 ? "debit" : "even";
        return (
          <li key={person.id} className={cn(rowClass, "min-h-[4.25rem] gap-3 [--inset:4.25rem]")}>
            <Avatar person={person} />
            <div className="grid min-w-0 flex-1 gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <strong className="truncate text-subhead font-semibold">{person.name}</strong>
                <span
                  className={cn(
                    "money shrink-0 text-subhead font-semibold",
                    tone === "credit" && "text-credit",
                    tone === "debit" && "text-debit",
                    tone === "even" && "text-label-2",
                  )}
                >
                  {signed(person.balance)}
                </span>
              </div>
              <div className="relative h-1.5 rounded-full bg-fill-4" aria-hidden="true">
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-label-4" />
                {tone !== "even" && (
                  <span
                    className={cn("absolute inset-y-0 rounded-full", tone === "credit" ? "left-1/2 bg-credit" : "right-1/2 bg-debit")}
                    style={{ width: `${width}%` }}
                  />
                )}
              </div>
              <div className="flex justify-between gap-2 text-caption1 text-label-2">
                <span className="truncate">
                  {detailed ? `Pagou ${brl(person.paid)} · Cota ${brl(person.share)}` : `Pagou ${brl(person.paid)}`}
                </span>
                <span className="shrink-0">{tone === "credit" ? "a receber" : tone === "debit" ? "a pagar" : "em dia"}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TransferRows({
  transfers,
  people,
  actions,
}: {
  transfers: Transfer[];
  people: Map<string, Participant>;
  /** Botões extras por transferência (Pix, registrar pagamento). */
  actions?: (transfer: Transfer) => ReactNode;
}) {
  const names = shortNames([...people.values()]);
  return (
    <ul>
      {transfers.map((transfer) => {
        const { from, to, cents } = transfer;
        const sender = people.get(from)!;
        const receiver = people.get(to)!;
        const extra = actions?.(transfer);
        return (
          <li key={`${from}-${to}`} className={cn(rowClass, "min-h-16 flex-wrap gap-2.5 [--inset:1rem]")}>
            <span className="flex shrink-0 items-center">
              <Avatar person={sender} size="sm" ring />
              <span className="z-10 -mx-1.5 grid size-5 place-items-center rounded-full bg-elevated text-label-2 shadow-[0_0_0_0.5px_var(--separator)]">
                <ArrowRight className="size-3" strokeWidth={2.6} aria-hidden="true" />
              </span>
              <Avatar person={receiver} size="sm" ring />
            </span>
            <span className="min-w-0 flex-1 text-subhead leading-tight">
              <strong className="font-semibold">{names.get(from)}</strong>
              <span className="text-label-2"> paga </span>
              <strong className="font-semibold">{names.get(to)}</strong>
            </span>
            <strong className="money shrink-0 text-body font-semibold">{brl(cents)}</strong>
            {extra && <span className="flex w-full justify-end gap-2 pl-[4.6rem] sm:w-auto sm:pl-0">{extra}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Diagrama do acerto: quem paga à esquerda, quem recebe à direita e fitas
 * com espessura proporcional ao valor de cada transferência. Há duas
 * geometrias, uma larga e uma compacta, para o texto não encolher no celular.
 */
export function TransferFlow({ transfers, people }: { transfers: Transfer[]; people: Map<string, Participant> }) {
  return (
    <>
      <FlowDiagram transfers={transfers} people={people} width={640} side={150} className="hidden sm:block" />
      <FlowDiagram transfers={transfers} people={people} width={360} side={78} className="sm:hidden" />
    </>
  );
}

function FlowDiagram({
  transfers,
  people,
  width,
  side,
  className,
}: {
  transfers: Transfer[];
  people: Map<string, Participant>;
  width: number;
  side: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const names = shortNames([...people.values()]);
  const debtors = [...new Set(transfers.map((transfer) => transfer.from))];
  const creditors = [...new Set(transfers.map((transfer) => transfer.to))];
  const rowHeight = 80;
  const rows = Math.max(debtors.length, creditors.length);
  const height = rows * rowHeight;
  const radius = 22;
  const left = side;
  const right = width - side;
  const yFor = (index: number, count: number) => (height - count * rowHeight) / 2 + rowHeight * index + rowHeight / 2;
  const maxCents = Math.max(...transfers.map((transfer) => transfer.cents));

  const node = (id: string, x: number, y: number, labelSide: "start" | "end") => {
    const person = people.get(id)!;
    const [from, to] = avatarColor(person.color);
    return (
      <g key={id}>
        <defs>
          <linearGradient id={`avatar-${uid}-${id}`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <circle cx={x} cy={y} r={radius + 3} className="fill-elevated" />
        <circle cx={x} cy={y} r={radius} fill={`url(#avatar-${uid}-${id})`} />
        <text x={x} y={y + 5} textAnchor="middle" className="fill-white text-[14px] font-bold">
          {initials(person.name)}
        </text>
        <text
          x={labelSide === "end" ? x - radius - 8 : x + radius + 8}
          y={y + 5}
          textAnchor={labelSide}
          className="fill-label text-[15px] font-semibold"
        >
          {names.get(id)}
        </text>
      </g>
    );
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn("h-auto w-full", className)} role="img" aria-label="Diagrama das transferências sugeridas">
      <defs>
        {transfers.map((transfer, index) => (
          <linearGradient key={index} id={`flow-${uid}-${index}`} x1="0" x2="1">
            <stop offset="0" stopColor={avatarColor(people.get(transfer.from)!.color)[1]} />
            <stop offset="1" stopColor={avatarColor(people.get(transfer.to)!.color)[1]} />
          </linearGradient>
        ))}
      </defs>
      {transfers.map((transfer, index) => {
        const y1 = yFor(debtors.indexOf(transfer.from), debtors.length);
        const y2 = yFor(creditors.indexOf(transfer.to), creditors.length);
        const stroke = 5 + (transfer.cents / maxCents) * 15;
        const midX = (left + right) / 2;
        const path = `M${left} ${y1} C${midX} ${y1} ${midX} ${y2} ${right} ${y2}`;
        const labelY = (y1 * 0.55 + y2 * 0.45);
        const label = brl(transfer.cents);
        const labelWidth = label.length * 8.2 + 22;
        return (
          <g key={index}>
            <path d={path} fill="none" stroke={`url(#flow-${uid}-${index})`} strokeWidth={stroke} strokeLinecap="round" opacity="0.26" />
            <path d={path} fill="none" stroke={`url(#flow-${uid}-${index})`} strokeWidth="2" strokeLinecap="round" />
            <rect
              x={midX - labelWidth / 2}
              y={labelY - 14}
              width={labelWidth}
              height="28"
              rx="14"
              className="fill-elevated dark:fill-tertiary"
              style={{ filter: "drop-shadow(0 2px 6px rgb(0 0 0 / 0.14))" }}
            />
            <text x={midX} y={labelY + 5} textAnchor="middle" className="money fill-label text-[13.5px] font-bold">
              {label}
            </text>
          </g>
        );
      })}
      {debtors.map((id, index) => node(id, left, yFor(index, debtors.length), "end"))}
      {creditors.map((id, index) => node(id, right, yFor(index, creditors.length), "start"))}
    </svg>
  );
}
