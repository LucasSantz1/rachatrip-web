"use client";

import { CircleCheck, FilePlus2, History, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchActivity, listMembers, type ActivityEntry, type Member } from "@/lib/cloud";
import { brl, shortNames } from "@/lib/format";
import { useRachaTrip } from "../provider";
import { Sheet } from "../sheet";
import { useSheetState } from "./shared";

const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

/** Histórico da viagem: quem lançou, editou, pagou ou confirmou o quê. */
export function HistorySheet() {
  const { trip } = useRachaTrip();
  const sheet = useSheetState();
  const [entries, setEntries] = useState<ActivityEntry[]>();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string>();
  const names = shortNames(trip.participants);

  useEffect(() => {
    let alive = true;
    Promise.all([fetchActivity(trip.id), listMembers(trip.id).catch(() => [] as Member[])])
      .then(([activity, people]) => {
        if (!alive) return;
        setEntries(activity);
        setMembers(people);
      })
      .catch((failure: Error) => alive && setError(failure.message));
    return () => {
      alive = false;
    };
  }, [trip.id]);

  const actor = (id: string | null) => {
    const member = members.find((item) => item.user_id === id);
    if (member?.participant_id && names.has(member.participant_id)) return names.get(member.participant_id)!;
    if (member?.email) return member.email.split("@")[0];
    return "Alguém";
  };

  const describe = (entry: ActivityEntry) => {
    const s = entry.summary as Record<string, string | number | null>;
    const value = typeof s.cents === "number" ? ` (${brl(s.cents)})` : "";
    const pair = s.from_id ? `${names.get(String(s.from_id)) ?? "?"} → ${names.get(String(s.to_id)) ?? "?"}` : "";
    switch (entry.action) {
      case "expense.created":
        return `lançou “${s.description}”${value}`;
      case "expense.updated":
        return `editou “${s.description}”${value}`;
      case "expense.deleted":
        return `excluiu “${s.description}”`;
      case "payment.created":
        return `registrou um pagamento ${pair}${value}`;
      case "payment.confirmed":
        return `confirmou o pagamento ${pair}${value}`;
      case "payment.updated":
        return `editou o pagamento ${pair}${value}`;
      case "payment.deleted":
        return `excluiu o pagamento ${pair}`;
      case "participant.created":
        return `adicionou ${s.name}`;
      case "participant.updated":
        return `atualizou ${s.name}`;
      case "participant.deleted":
        return `removeu ${s.name}`;
      case "attachment.created":
        return "anexou um comprovante";
      case "attachment.deleted":
        return "removeu um comprovante";
      case "trip.created":
        return "criou a viagem";
      default:
        return "editou os dados da viagem";
    }
  };

  const Icon = ({ action }: { action: string }) => {
    const className = "size-4";
    if (action.endsWith(".deleted")) return <Trash2 className={className} />;
    if (action === "payment.confirmed") return <CircleCheck className={className} />;
    if (action.startsWith("attachment")) return <FilePlus2 className={className} />;
    if (action.endsWith(".created")) return <Plus className={className} />;
    return <Pencil className={className} />;
  };

  const groups = new Map<string, ActivityEntry[]>();
  for (const entry of entries ?? []) {
    const label = day.format(new Date(entry.created_at));
    groups.set(label, [...(groups.get(label) ?? []), entry]);
  }

  return (
    <Sheet open={sheet.open} onOpenChange={sheet.onOpenChange} title="Histórico" description={trip.name} submitLabel="" onSubmit={() => undefined} readOnly>
      {error && <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">{error}</p>}
      {!error && !entries && <p className="px-1 text-subhead text-label-2">Carregando…</p>}
      {entries?.length === 0 && (
        <div className="grid justify-items-center gap-2 py-6 text-center text-label-2">
          <History className="size-8" />
          <p className="text-subhead">Nada por aqui ainda.</p>
        </div>
      )}
      {[...groups].map(([label, items]) => (
        <section key={label} className="grid gap-1.5">
          <h3 className="px-4 text-footnote font-semibold text-label-2 first-letter:uppercase">{label}</h3>
          <ul className="surface overflow-hidden rounded-2xl">
            {items.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 border-b border-separator px-4 py-3 last:border-0">
                <span
                  className={
                    entry.action.endsWith(".deleted")
                      ? "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-debit-soft text-debit"
                      : entry.action === "payment.confirmed"
                        ? "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-credit-soft text-credit"
                        : "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-tint-soft text-tint-text"
                  }
                >
                  <Icon action={entry.action} />
                </span>
                <span className="min-w-0 flex-1 text-subhead">
                  <strong className="font-semibold">{actor(entry.actor_id)}</strong> {describe(entry)}
                </span>
                <time className="shrink-0 text-footnote text-label-2" dateTime={entry.created_at}>
                  {time.format(new Date(entry.created_at))}
                </time>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
