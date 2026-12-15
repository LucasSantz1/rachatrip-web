"use client";

import { ArrowLeft, Download, ImageDown, Printer, Share } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { closingImage, shareOrDownload } from "@/lib/closing-image";
import { categories } from "@/lib/demo";
import { brl, plural, shortNames, signed, tripDates, tripLengthInDays } from "@/lib/format";
import { normalizePixKey, pixKeyLabel } from "@/lib/pix";
import { peopleOf } from "@/lib/trip-actions";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { CategoryBar, sortedCategories } from "../charts";
import { CategoryIcon, categoryColor } from "../category-icon";
import { copyText } from "../editors/shared";
import { useRachaTrip } from "../provider";
import { TripCover } from "../trip-cover";

/** Resumo final da viagem, pronto para imprimir, salvar em PDF ou mandar no grupo. */
export function ClosingView() {
  const { trip, report, settlement, exportSummary } = useRachaTrip();
  const names = shortNames(trip.participants);
  const headcount = peopleOf(trip).length;
  const days = tripLengthInDays(trip);
  const transfers = settlement.status === "ready" ? settlement.transfers : [];
  const confirmed = (trip.payments ?? []).filter((payment) => payment.status === "confirmed");
  const dates = tripDates(trip);

  const text = [
    `🧳 ${trip.name}${trip.destination ? ` — ${trip.destination}` : ""}`,
    dates,
    "",
    `Total: ${brl(report.total)}${headcount ? ` · ${brl(Math.round(report.total / headcount))} por pessoa` : ""}`,
    ...sortedCategories(report.categories).map(([key, cents]) => `• ${categories[key].label}: ${brl(cents)}`),
    "",
    transfers.length ? "Para acertar:" : "Tudo acertado! ✅",
    ...transfers.map((transfer) => {
      const receiver = trip.participants.find((person) => person.id === transfer.to);
      return `• ${names.get(transfer.from)} paga ${names.get(transfer.to)} ${brl(transfer.cents)}${receiver?.pixKey ? ` (Pix: ${receiver.pixKey})` : ""}`;
    }),
    "",
    "Feito com o RachaTrip",
  ]
    .filter((line, index, lines) => line !== undefined && !(line === "" && lines[index - 1] === ""))
    .join("\n");

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: `Fechamento · ${trip.name}`, text });
        return;
      } catch {
        // cancelado: cai na cópia
      }
    }
    await copyText(text, "Resumo copiado. Cole no grupo.");
  };

  return (
    <article className="mx-auto max-w-3xl pt-2 print:max-w-none print:pt-0">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button asChild variant="glass" size="sm">
          <Link href="/app/acertos/">
            <ArrowLeft />
            Acertos
          </Link>
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="glass" size="sm" onClick={exportSummary} disabled={settlement.status !== "ready"}>
            <Download />
            CSV
          </Button>
          <Button variant="glass" size="sm" onClick={share}>
            <Share />
            Mandar no grupo
          </Button>
          <Button
            variant="glass"
            size="sm"
            onClick={async () => {
              try {
                const file = await closingImage(trip, report, transfers, headcount);
                const result = await shareOrDownload(file, `Fechamento · ${trip.name}`);
                if (result === "downloaded") toast.success("Imagem salva.");
              } catch (failure) {
                toast.error((failure as Error).message);
              }
            }}
          >
            <ImageDown />
            Imagem
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer />
            Imprimir ou PDF
          </Button>
        </div>
      </div>

      <header className="relative isolate overflow-hidden rounded-[1.75rem] p-6 text-white print:rounded-none print:p-0 print:text-black">
        <TripCover trip={trip} detail={false} className="absolute inset-0 -z-20 print:hidden" sizes="48rem" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.65),rgb(0_0_0/0.15))] print:hidden" />
        <p className="text-footnote font-semibold tracking-wide uppercase opacity-90">Fechamento da viagem</p>
        <h1 className="mt-1 text-[2.25rem] leading-tight font-bold tracking-tight">{trip.name}</h1>
        <p className="mt-1 text-subhead opacity-90">{[trip.destination, dates].filter(Boolean).join(" · ") || "Sem datas"}</p>
        <dl className="mt-6 grid grid-cols-3 gap-3">
          {[
            ["Total", brl(report.total)],
            ["Por pessoa", headcount ? brl(Math.round(report.total / headcount)) : "—"],
            [days ? "Por dia" : "Despesas", days ? brl(Math.round(report.total / days)) : String(trip.expenses.length)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-white/14 p-3 backdrop-blur-md print:border print:border-black/15 print:bg-transparent">
              <dt className="text-caption1 font-semibold opacity-85">{label}</dt>
              <dd className="money mt-0.5 font-rounded text-title3 font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section className="mt-8 print:break-inside-avoid">
        <h2 className="mb-2 px-1 text-title3 font-bold">Para onde foi o dinheiro</h2>
        <div className="surface grid gap-4 rounded-2xl p-4 print:shadow-none">
          {report.total > 0 && <CategoryBar entries={sortedCategories(report.categories)} total={report.total} className="h-3" />}
          <ul className="grid gap-3">
            {sortedCategories(report.categories).map(([key, cents]) => {
              const limit = trip.categoryBudgets?.[key];
              return (
                <li key={key} className="flex items-center gap-3">
                  <CategoryIcon category={key} size="sm" />
                  <span className="flex-1 text-subhead">{categories[key].label}</span>
                  {limit ? (
                    <span className={cn("text-footnote", cents > limit ? "font-semibold text-debit" : "text-label-2")}>
                      orçamento {brl(limit)}
                    </span>
                  ) : null}
                  <span className="text-footnote text-label-2">{Math.round((cents / report.total) * 100)}%</span>
                  <strong className="money w-28 text-right text-subhead font-semibold" style={{ color: categoryColor(key) }}>
                    {brl(cents)}
                  </strong>
                </li>
              );
            })}
          </ul>
          {trip.budgetCents ? (
            <p className={cn("text-footnote", report.total > trip.budgetCents ? "font-semibold text-debit" : "text-label-2")}>
              Orçamento da viagem: {brl(trip.budgetCents)} ·{" "}
              {report.total > trip.budgetCents ? `passou ${brl(report.total - trip.budgetCents)}` : `sobraram ${brl(trip.budgetCents - report.total)}`}
            </p>
          ) : null}
        </div>
      </section>

      <section className="mt-8 print:break-inside-avoid">
        <h2 className="mb-2 px-1 text-title3 font-bold">Quanto cada um</h2>
        <div className="surface overflow-x-auto rounded-2xl print:shadow-none">
          <table className="w-full min-w-[32rem] text-left text-subhead">
            <thead className="text-footnote text-label-2">
              <tr className="border-b border-separator">
                <th className="px-4 py-2.5 font-semibold">Pessoa</th>
                <th className="px-3 py-2.5 text-right font-semibold">Pagou</th>
                <th className="px-3 py-2.5 text-right font-semibold">Cota</th>
                <th className="px-3 py-2.5 text-right font-semibold">Acertos</th>
                <th className="px-4 py-2.5 text-right font-semibold">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {report.people.map((person) => (
                <tr key={person.id} className="border-b border-separator last:border-0">
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <Avatar person={person} size="sm" className="print:hidden" />
                      <span className="font-semibold">{person.name}</span>
                    </span>
                  </td>
                  <td className="money px-3 py-2.5 text-right">{brl(person.paid)}</td>
                  <td className="money px-3 py-2.5 text-right">{brl(person.share)}</td>
                  <td className="money px-3 py-2.5 text-right">{person.sent - person.received ? signed(person.sent - person.received) : "—"}</td>
                  <td className={cn("money px-4 py-2.5 text-right font-semibold", person.balance > 0 && "text-credit", person.balance < 0 && "text-debit")}>
                    {person.balance ? signed(person.balance) : "Quite"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8 print:break-inside-avoid">
        <h2 className="mb-2 px-1 text-title3 font-bold">{transfers.length ? `Falta acertar (${plural(transfers.length, "transferência")})` : "Contas acertadas"}</h2>
        <ul className="surface overflow-hidden rounded-2xl print:shadow-none">
          {transfers.length === 0 && <li className="px-4 py-4 text-subhead text-label-2">Ninguém deve nada a ninguém. 🎉</li>}
          {transfers.map((transfer) => {
            const receiver = trip.participants.find((person) => person.id === transfer.to);
            const key = receiver?.pixKey ? normalizePixKey(receiver.pixKey) : null;
            return (
              <li key={`${transfer.from}-${transfer.to}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-separator px-4 py-3 last:border-0">
                <span className="flex-1 text-subhead">
                  <strong className="font-semibold">{names.get(transfer.from)}</strong> paga <strong className="font-semibold">{names.get(transfer.to)}</strong>
                  {receiver?.pixKey && (
                    <span className="block text-footnote text-label-2">
                      Pix ({key ? pixKeyLabel[key.type] : "chave"}): {receiver.pixKey}
                    </span>
                  )}
                </span>
                <strong className="money text-body font-semibold">{brl(transfer.cents)}</strong>
              </li>
            );
          })}
        </ul>
      </section>

      {confirmed.length > 0 && (
        <section className="mt-8 print:break-inside-avoid">
          <h2 className="mb-2 px-1 text-title3 font-bold">Pagamentos já feitos</h2>
          <ul className="surface overflow-hidden rounded-2xl print:shadow-none">
            {confirmed.map((payment) => (
              <li key={payment.id} className="flex items-center gap-3 border-b border-separator px-4 py-3 text-subhead last:border-0">
                <span className="flex-1">
                  {names.get(payment.fromId)} → {names.get(payment.toId)}
                </span>
                <span className="money font-semibold">{brl(payment.cents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-8 text-center text-footnote text-label-2">
        Gerado pelo RachaTrip em {new Date().toLocaleDateString("pt-BR", { dateStyle: "long" })}
      </p>
    </article>
  );
}
