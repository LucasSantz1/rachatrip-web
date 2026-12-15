"use client";

import { Ban, ChevronRight, Copy, ExternalLink, Link2, RefreshCw, Search, ShieldCheck, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ACTION_LABELS,
  accessLink,
  auditLog,
  banUser,
  deleteUser,
  listTrips,
  listUsers,
  overview,
  participantLink,
  receiptUrl,
  tripDetail,
  userDetail,
  type AdminTrip,
  type AdminTripRow,
  type AdminUser,
  type AdminUserDetail,
  type AuditEntry,
  type Overview,
} from "@/lib/admin";
import { categories } from "@/lib/demo";
import { minimumTransfers, summarize } from "@/lib/finance";
import { brl, eventDate, plural, shortNames, tripDates } from "@/lib/format";
import { formatPhone } from "@/lib/reminder";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { BalanceChart, TransferRows } from "../charts";
import { copyText, groupBodyClass, InfoRow } from "../editors/shared";
import { ExpenseList } from "../expense-list";
import { Group } from "../ui";
import { DailyBars } from "./admin-chart";

const ACTIVITY: Record<string, string> = {
  "trip.created": "criou a viagem",
  "trip.updated": "editou a viagem",
  "trip.deleted": "excluiu a viagem",
  "participant.created": "adicionou",
  "participant.updated": "atualizou",
  "participant.deleted": "removeu",
  "expense.created": "lançou",
  "expense.updated": "editou",
  "expense.deleted": "excluiu",
  "payment.created": "registrou um pagamento",
  "payment.updated": "editou um pagamento",
  "payment.confirmed": "confirmou um pagamento",
  "payment.deleted": "excluiu um pagamento",
  "attachment.created": "anexou um comprovante",
  "attachment.deleted": "removeu um comprovante",
};

const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    load()
      .then((value) => {
        if (!alive) return;
        setData(value);
        setError(undefined);
      })
      .catch((failure: Error) => alive && setError(failure.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, reload: useCallback(() => setTick((value) => value + 1), []) };
}

function Failure({ message }: { message?: string }) {
  return message ? <p className="rounded-xl bg-debit-soft px-4 py-3 text-subhead text-debit">{message}</p> : null;
}

function Loading() {
  return <p className="px-1 text-subhead text-label-2">Carregando…</p>;
}

function Tile({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="surface grid gap-1 rounded-2xl p-4">
      <span className="text-footnote font-semibold text-label-2">{label}</span>
      <strong className="money font-rounded text-title1 leading-none font-bold">{value}</strong>
      {note && <span className="text-caption1 text-label-2">{note}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function OverviewSection() {
  const { data, error } = useLoad<Overview>(overview, []);
  if (error) return <Failure message={error} />;
  if (!data) return <Loading />;
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Contas" value={data.users} note={`${data.new_users_7d} novas em 7 dias`} />
        <Tile label="Ativas em 7 dias" value={data.active_users_7d} note={`${data.anonymous_users} entraram só por link`} />
        <Tile label="Viagens" value={data.trips} note={`${data.trips_active_30d} com movimento em 30 dias`} />
        <Tile label="Participantes" value={data.participants} />
        <Tile label="Despesas" value={data.expenses} note={brl(Number(data.expenses_cents))} />
        <Tile label="Pagamentos" value={data.payments} note={`${data.payments_pending} aguardando confirmação`} />
        <Tile label="Comprovantes" value={data.attachments} />
        <Tile label="Contas bloqueadas" value={data.banned_users} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <DailyBars title="Contas novas por dia" unit={["conta", "contas"]} data={data.daily.map((item) => ({ day: item.day, value: Number(item.users) }))} />
        <DailyBars title="Despesas lançadas por dia" unit={["despesa", "despesas"]} data={data.daily.map((item) => ({ day: item.day, value: Number(item.expenses) }))} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="relative block">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-label-3" aria-hidden="true" />
      <Input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="h-11 pl-10" aria-label={placeholder} />
    </label>
  );
}

function useDebounced(value: string, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function UsersSection({ onOpenTrip }: { onOpenTrip: (tripId: string) => void }) {
  const [search, setSearch] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [selected, setSelected] = useState<string>();
  const query = useDebounced(search);
  const { data, error, reload } = useLoad<AdminUser[]>(() => listUsers(query, anonymous), [query, anonymous]);

  if (selected) return <UserDetail userId={selected} onBack={() => (setSelected(undefined), reload())} onOpenTrip={onOpenTrip} />;
  return (
    <div className="grid gap-4">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
        <SearchBar value={search} onChange={setSearch} placeholder="Buscar por e-mail ou id" />
        <label className="flex items-center gap-2 px-1 text-subhead text-label-2">
          <input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} className="size-4 accent-[var(--tint)]" />
          Incluir acessos só por link
        </label>
      </div>
      <Failure message={error} />
      {!data && !error && <Loading />}
      {data && (
        <>
          <p className="px-1 text-footnote text-label-2">{plural(Number(data[0]?.total_count ?? 0), "conta")}</p>
          <ul className="surface overflow-hidden rounded-2xl">
            {data.map((user) => (
              <li key={user.id} className="border-b border-separator last:border-0">
                <button type="button" onClick={() => setSelected(user.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4">
                  <span className="grid min-w-0 flex-1">
                    <span className="flex items-center gap-2 truncate text-body font-semibold">
                      <span className="truncate">{user.email ?? "Acesso por link"}</span>
                      {user.is_platform_admin && <ShieldCheck className="size-4 shrink-0 text-tint-text" aria-label="Dono do sistema" />}
                      {user.banned_until && new Date(user.banned_until) > new Date() && (
                        <span className="rounded-full bg-debit-soft px-2 py-0.5 text-caption1 font-semibold text-debit">Bloqueada</span>
                      )}
                    </span>
                    <span className="truncate text-footnote text-label-2">
                      {user.provider === "google" ? "Google" : user.is_anonymous ? "Link" : "E-mail"} · criada {when(user.created_at)} · último acesso{" "}
                      {when(user.last_sign_in_at)}
                    </span>
                  </span>
                  <span className="hidden text-right text-footnote text-label-2 sm:block">
                    {plural(Number(user.member_trips), "viagem", "viagens")}
                    <br />
                    {Number(user.owned_trips)} como dono
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-label-3" />
                </button>
              </li>
            ))}
            {!data.length && <li className="px-4 py-6 text-center text-subhead text-label-2">Nenhuma conta encontrada.</li>}
          </ul>
        </>
      )}
    </div>
  );
}

function UserDetail({ userId, onBack, onOpenTrip }: { userId: string; onBack: () => void; onOpenTrip: (tripId: string) => void }) {
  const { data, error, reload } = useLoad<AdminUserDetail>(() => userDetail(userId), [userId]);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string>();
  const banned = data?.user.banned_until ? new Date(data.user.banned_until) > new Date() : false;

  const run = async (task: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await task();
      toast.success(done);
      reload();
    } catch (failure) {
      toast.error((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5">
      <Button variant="plain" className="justify-self-start" onClick={onBack}>
        <Undo2 />
        Voltar para as contas
      </Button>
      <Failure message={error} />
      {!data && !error && <Loading />}
      {data && (
        <>
          <div className={groupBodyClass}>
            <InfoRow label="E-mail">{data.user.email ?? "Acesso por link"}</InfoRow>
            <InfoRow label="Entra com">{data.user.provider === "google" ? "Google" : data.user.is_anonymous ? "Link pessoal" : "E-mail e senha"}</InfoRow>
            <InfoRow label="Criada">{when(data.user.created_at)}</InfoRow>
            <InfoRow label="E-mail confirmado">{when(data.user.email_confirmed_at)}</InfoRow>
            <InfoRow label="Último acesso">{when(data.user.last_sign_in_at)}</InfoRow>
            <InfoRow label="Situação">{banned ? <span className="text-debit">Bloqueada</span> : "Ativa"}</InfoRow>
            <InfoRow label="Id">
              <span className="font-mono text-caption1 select-all">{data.user.id}</span>
            </InfoRow>
          </div>

          <Group title="Viagens" id="admin-user-trips">
            <ul>
              {data.trips.map((trip) => (
                <li key={trip.trip_id} className="border-b border-separator last:border-0">
                  <button type="button" onClick={() => onOpenTrip(trip.trip_id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4">
                    <span className="min-w-0 flex-1 truncate text-body">{trip.name}</span>
                    <span className="text-footnote text-label-2">{{ owner: "Dono", admin: "Administrador", participant: "Participante" }[trip.role]}</span>
                    <ChevronRight className="size-4 text-label-3" />
                  </button>
                </li>
              ))}
              {!data.trips.length && <li className="px-4 py-4 text-subhead text-label-2">Nenhuma viagem.</li>}
            </ul>
          </Group>

          <Group title="Suporte" id="admin-user-support">
            <div className="grid gap-3 p-4">
              {!data.user.is_anonymous && (
                <div className="grid gap-2">
                  <Button variant="soft" disabled={busy} onClick={() => run(async () => setLink((await accessLink(userId)).url), "Link de acesso gerado.")}>
                    <Link2 />
                    Gerar link para criar senha nova
                  </Button>
                  {link && (
                    <div className="grid gap-2 rounded-xl bg-fill-4 p-3">
                      <p className="font-mono text-caption1 break-all">{link}</p>
                      <Button size="sm" variant="secondary" className="justify-self-start" onClick={() => copyText(link, "Link copiado. Mande só para a própria pessoa.")}>
                        <Copy />
                        Copiar
                      </Button>
                      <p className="text-footnote text-label-2">Vale uma vez e expira em pouco tempo. Quem abrir entra na conta: mande só para a dona do e-mail.</p>
                    </div>
                  )}
                </div>
              )}
              <Button variant={banned ? "secondary" : "destructive"} disabled={busy} onClick={() => run(() => banUser(userId, !banned), banned ? "Conta desbloqueada." : "Conta bloqueada.")}>
                <Ban />
                {banned ? "Desbloquear conta" : "Bloquear conta"}
              </Button>
              <Button
                variant="destructive-filled"
                disabled={busy}
                onClick={() => {
                  const label = data.user.email ?? "EXCLUIR";
                  const typed = window.prompt(
                    `Excluir a conta de vez? Viagens em que ela é a única administradora são apagadas com tudo dentro. Para confirmar, digite: ${label}`,
                  );
                  if (typed?.trim() === label) void run(() => deleteUser(userId).then(onBack), "Conta excluída.");
                  else if (typed !== null) toast.error("Texto não confere. Nada foi excluído.");
                }}
              >
                <Trash2 />
                Excluir conta
              </Button>
            </div>
          </Group>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function TripsSection({ openTripId, onOpenTrip }: { openTripId?: string; onOpenTrip: (tripId?: string) => void }) {
  const [search, setSearch] = useState("");
  const query = useDebounced(search);
  const { data, error } = useLoad<AdminTripRow[]>(() => listTrips(query), [query]);

  if (openTripId) return <TripSupport tripId={openTripId} onBack={() => onOpenTrip(undefined)} />;
  return (
    <div className="grid gap-4">
      <SearchBar value={search} onChange={setSearch} placeholder="Buscar por nome, destino ou id" />
      <Failure message={error} />
      {!data && !error && <Loading />}
      {data && (
        <>
          <p className="px-1 text-footnote text-label-2">{plural(Number(data[0]?.total_count ?? 0), "viagem", "viagens")}</p>
          <ul className="surface overflow-hidden rounded-2xl">
            {data.map((trip) => (
              <li key={trip.id} className="border-b border-separator last:border-0">
                <button type="button" onClick={() => onOpenTrip(trip.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4">
                  <span className="grid min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-body font-semibold">
                      <span className="truncate">{trip.name}</span>
                      {trip.deleted_at && <span className="rounded-full bg-fill-3 px-2 py-0.5 text-caption1 font-semibold text-label-2">Excluída</span>}
                    </span>
                    <span className="truncate text-footnote text-label-2">
                      {[trip.destination, trip.owner_email, `${plural(Number(trip.members), "acesso")}`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="text-right">
                    <strong className="money block text-subhead font-semibold">{brl(Number(trip.total_cents))}</strong>
                    <span className="text-footnote text-label-2">{plural(Number(trip.expenses), "despesa")}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-label-3" />
                </button>
              </li>
            ))}
            {!data.length && <li className="px-4 py-6 text-center text-subhead text-label-2">Nenhuma viagem encontrada.</li>}
          </ul>
        </>
      )}
    </div>
  );
}

const roleLabel = { owner: "Dono", admin: "Administrador", participant: "Participante" } as const;

function TripSupport({ tripId, onBack }: { tripId: string; onBack: () => void }) {
  const { data, error, reload } = useLoad<AdminTrip>(() => tripDetail(tripId), [tripId]);
  const report = useMemo(() => (data ? summarize(data.trip.participants, data.trip.expenses, data.trip.payments ?? []) : null), [data]);
  const transfers = useMemo(() => (report ? minimumTransfers(report.people.map((person) => ({ id: person.id, balance: person.balance }))) : []), [report]);
  const [links, setLinks] = useState<Record<string, string>>({});

  if (error)
    return (
      <div className="grid gap-4">
        <Button variant="plain" className="justify-self-start" onClick={onBack}>
          <Undo2 />
          Voltar
        </Button>
        <Failure message={error} />
      </div>
    );
  if (!data || !report) return <Loading />;

  const { trip } = data;
  const names = shortNames(trip.participants);
  const people = new Map(trip.participants.map((person) => [person.id, person]));

  const showLink = async (participantId: string, rotate: boolean) => {
    if (rotate && !window.confirm("Gerar um link novo? O atual para de funcionar e quem entrou por ele perde o acesso.")) return;
    try {
      const url = await participantLink(participantId, rotate);
      setLinks((current) => ({ ...current, [participantId]: url }));
      if (rotate) reload();
    } catch (failure) {
      toast.error((failure as Error).message);
    }
  };

  const openReceipt = async (attachmentId: string) => {
    const tab = window.open("about:blank", "_blank");
    try {
      const { url } = await receiptUrl(attachmentId);
      if (tab) tab.location.assign(url);
      else window.location.assign(url);
    } catch (failure) {
      tab?.close();
      toast.error((failure as Error).message);
    }
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="plain" onClick={onBack}>
          <Undo2 />
          Voltar para as viagens
        </Button>
        <span className="ml-auto rounded-full bg-fill-3 px-3 py-1 text-footnote font-semibold text-label-2">Só leitura · acesso registrado</span>
      </div>
      <div>
        <h2 className="text-title1 font-bold tracking-tight">{trip.name}</h2>
        <p className="text-subhead text-label-2">
          {[trip.destination, tripDates(trip), data.deletedAt ? `excluída em ${when(data.deletedAt)}` : null].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Total" value={brl(report.total)} />
        <Tile label="Despesas" value={trip.expenses.length} />
        <Tile label="Pagamentos" value={trip.payments?.length ?? 0} />
        <Tile label="Comprovantes" value={trip.attachments?.length ?? 0} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Group title="Participantes" id="admin-trip-people">
          <ul>
            {trip.participants.map((person) => (
              <li key={person.id} className="grid gap-2 border-b border-separator px-4 py-3 last:border-0">
                <div className="flex items-center gap-3">
                  <Avatar person={person} size="sm" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-subhead font-semibold">{person.name}</strong>
                    <span className="block truncate text-footnote text-label-2">
                      {[person.pixKey && `Pix ${person.pixKey}`, person.phone && `Tel. ${formatPhone(person.phone)}`].filter(Boolean).join(" · ") || "Sem Pix nem telefone"}
                    </span>
                  </span>
                  {person.kind !== "fund" && (
                    <Button size="sm" variant="ghost" onClick={() => showLink(person.id, false)}>
                      <Link2 />
                      Link
                    </Button>
                  )}
                </div>
                {links[person.id] && (
                  <div className="grid gap-2 rounded-xl bg-fill-4 p-3">
                    <p className="font-mono text-caption1 break-all">{links[person.id]}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => copyText(links[person.id], "Link copiado.")}>
                        <Copy />
                        Copiar
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => showLink(person.id, true)}>
                        <RefreshCw />
                        Gerar novo e desativar este
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Group>
        <Group title="Quem tem acesso" id="admin-trip-members">
          <ul>
            {data.members.map((member) => (
              <li key={member.user_id} className="flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2 last:border-0">
                <span className="grid min-w-0 flex-1">
                  <span className="truncate text-subhead font-semibold">{member.email ?? "Acesso por link"}</span>
                  <span className="truncate text-footnote text-label-2">
                    {roleLabel[member.role]}
                    {member.participant_id && names.get(member.participant_id) ? ` · é ${names.get(member.participant_id)}` : ""} · desde {when(member.joined_at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Group>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Group title="Saldos" id="admin-trip-balances">
          <div className="p-4">
            <BalanceChart people={report.people} />
          </div>
        </Group>
        <Group title="Para acertar" id="admin-trip-transfers">
          {transfers.length ? (
            <TransferRows transfers={transfers} people={people} />
          ) : (
            <p className="px-4 py-4 text-subhead text-label-2">Contas acertadas.</p>
          )}
        </Group>
      </div>

      <Group title={`Despesas (${trip.expenses.length})`} id="admin-trip-expenses">
        <ExpenseList expenses={trip.expenses} people={trip.participants} onSelect={() => undefined} />
      </Group>

      <div className="grid gap-6 lg:grid-cols-2">
        <Group title="Pagamentos" id="admin-trip-payments">
          <ul>
            {(trip.payments ?? []).map((payment) => (
              <li key={payment.id} className="flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2 last:border-0">
                <span className="min-w-0 flex-1 text-subhead">
                  {names.get(payment.fromId)} → {names.get(payment.toId)}
                  <span className="block text-footnote text-label-2">
                    {eventDate(payment.date)} · {payment.status === "confirmed" ? "confirmado" : "pendente"}
                  </span>
                </span>
                <strong className="money text-subhead font-semibold">{brl(payment.cents)}</strong>
              </li>
            ))}
            {!trip.payments?.length && <li className="px-4 py-4 text-subhead text-label-2">Nenhum pagamento.</li>}
          </ul>
        </Group>
        <Group title="Comprovantes" id="admin-trip-receipts">
          <ul>
            {(trip.attachments ?? []).map((attachment) => {
              const expense = trip.expenses.find((item) => item.id === attachment.expenseId);
              const payment = trip.payments?.find((item) => item.id === attachment.paymentId);
              return (
                <li key={attachment.id} className="flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2 last:border-0">
                  <span className="min-w-0 flex-1 text-subhead">
                    <span className="block truncate">
                      {expense ? expense.description : payment ? `Pagamento ${names.get(payment.fromId)} → ${names.get(payment.toId)}` : "Comprovante"}
                    </span>
                    <span className="block text-footnote text-label-2">
                      {attachment.mimeType === "application/pdf" ? "PDF" : "Foto"} · {Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB
                    </span>
                  </span>
                  <Button size="sm" variant="soft" onClick={() => openReceipt(attachment.id)}>
                    <ExternalLink />
                    Abrir
                  </Button>
                </li>
              );
            })}
            {!trip.attachments?.length && <li className="px-4 py-4 text-subhead text-label-2">Nenhum comprovante.</li>}
          </ul>
        </Group>
      </div>

      <Group title="Histórico recente" id="admin-trip-activity">
        <ul>
          {data.activity.slice(0, 40).map((entry) => {
            const actor = data.members.find((member) => member.user_id === entry.actor_id);
            const who = actor?.participant_id ? names.get(actor.participant_id) : (actor?.email ?? "Alguém");
            const summary = entry.summary as { description?: string; name?: string; cents?: number };
            return (
              <li key={entry.id} className="flex items-center gap-3 border-b border-separator px-4 py-2.5 text-subhead last:border-0">
                <span className="min-w-0 flex-1 truncate">
                  <strong className="font-semibold">{who}</strong> {ACTIVITY[entry.action] ?? entry.action}
                  {summary.description ? ` “${summary.description}”` : summary.name ? ` ${summary.name}` : ""}
                  {typeof summary.cents === "number" ? ` · ${brl(summary.cents)}` : ""}
                </span>
                <time className="shrink-0 text-footnote text-label-2">{when(entry.created_at)}</time>
              </li>
            );
          })}
          {!data.activity.length && <li className="px-4 py-4 text-subhead text-label-2">Sem histórico.</li>}
        </ul>
      </Group>
      <p className="px-1 text-footnote text-label-2">
        Categorias: {[...report.categories].map(([key, cents]) => `${categories[key as keyof typeof categories]?.label ?? key} ${brl(cents)}`).join(" · ") || "—"}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function AuditSection() {
  const { data, error } = useLoad<AuditEntry[]>(auditLog, []);
  return (
    <div className="grid gap-4">
      <p className="px-1 text-subhead text-label-2">Cada vez que o painel abre uma conta, uma viagem ou um comprovante, ou faz uma ação de suporte, fica registrado aqui. O registro não pode ser apagado pelo app.</p>
      <Failure message={error} />
      {!data && !error && <Loading />}
      {data && (
        <ul className="surface overflow-hidden rounded-2xl">
          {data.map((entry) => (
            <li key={entry.id} className={cn("flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2 last:border-0")}>
              <span className="grid min-w-0 flex-1">
                <span className="truncate text-subhead font-semibold">{ACTION_LABELS[entry.action] ?? entry.action}</span>
                <span className="truncate text-footnote text-label-2">
                  {entry.admin_email ?? "—"} · {entry.target_type} {entry.target_id?.slice(0, 8)}
                </span>
              </span>
              <time className="shrink-0 text-footnote text-label-2">{when(entry.created_at)}</time>
            </li>
          ))}
          {!data.length && <li className="px-4 py-6 text-center text-subhead text-label-2">Nenhum acesso registrado ainda.</li>}
        </ul>
      )}
    </div>
  );
}
