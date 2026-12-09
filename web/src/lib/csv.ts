import { categories } from "./demo.ts";
import type { Summary, Transfer } from "./finance.ts";
import type { Participant, Trip } from "./types.ts";

const decimal = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

function csvCell(value: unknown, column: number) {
  const cell = String(value ?? "");
  const isAmount = column >= 8 && /^-?\d+,\d{2}$/.test(cell);
  // Evita que planilhas interpretem textos como fórmulas.
  const safe = !isAmount && /^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(cell) ? "'" + cell : cell;
  return '"' + safe.replaceAll('"', '""') + '"';
}

/**
 * Mesmo layout da versão original: separador ponto e vírgula, vírgula
 * decimal e 12 colunas. O BOM UTF-8 é adicionado em `downloadCsv`.
 */
export function buildCsv(item: Trip, report: Summary<Participant>, transfers: Transfer[]) {
  const people = new Map(report.people.map((person) => [person.id, person.name]));
  const rows: unknown[][] = [
    ["Tipo", "Viagem", "Data", "Descrição", "Categoria", "De / Participante", "Para / Pagador", "Pessoas no rateio", "Valor (R$)", "Pagou (R$)", "Cota (R$)", "Saldo (R$)"],
    ["Total", item.name, "", item.destination, "", "", "", "", decimal(report.total)],
    ...item.expenses.map((expense) => [
      "Despesa", item.name, expense.date, expense.description, categories[expense.category].label,
      "", people.get(expense.payerId), expense.participantIds.map((personId) => people.get(personId)).join(", "), decimal(expense.cents),
    ]),
    ...report.people.map((person) => ["Saldo", item.name, "", "", "", person.name, "", "", "", decimal(person.paid), decimal(person.share), decimal(person.balance)]),
    ...transfers.map((transfer) => ["Transferência sugerida", item.name, "", "", "", people.get(transfer.from), people.get(transfer.to), "", decimal(transfer.cents)]),
  ];
  return rows.map((row) => Array.from({ length: 12 }, (_, column) => csvCell(row[column], column)).join(";")).join("\r\n");
}

export function csvFileName(item: Trip) {
  const slug = item.name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `rachatrip-${slug || "viagem"}.csv`;
}

export function downloadCsv(item: Trip, report: Summary<Participant>, transfers: Transfer[]) {
  const csv = buildCsv(item, report, transfers);
  const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = csvFileName(item);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
