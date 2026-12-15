"use client";

import { ChevronRight, Cloud, Crown, RefreshCw, ShieldCheck, UserMinus, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminInviteLink, listMembers, removeMember, rotateAdminInvite, setMemberRole, shareTrip, useCloud, type Member } from "@/lib/cloud";
import { firstName } from "@/lib/format";
import { peopleOf } from "@/lib/trip-actions";
import type { TripRole } from "@/lib/types";
import { useRachaTrip } from "../provider";
import { Sheet } from "../sheet";
import { LoginPrompt } from "./account";
import { CopyButton, PersonMark, ShareButton, useSheetState } from "./shared";

const roleLabel: Record<TripRole, string> = { owner: "Dono", admin: "Administrador", participant: "Participante" };

export function ShareSheet() {
  const { trip, isAdmin, me, openEditor } = useRachaTrip();
  const cloud = useCloud();
  const sheet = useSheetState();
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<string>();
  const [members, setMembers] = useState<Member[]>();
  const owner = trip.sync?.role === "owner";
  const people = peopleOf(trip);

  useEffect(() => {
    if (!trip.sync || !isAdmin) return;
    let alive = true;
    listMembers(trip.id)
      .then((list) => alive && setMembers(list))
      .catch(() => alive && setMembers([]));
    return () => {
      alive = false;
    };
  }, [trip.id, trip.sync, isAdmin]);

  const reloadMembers = async () => setMembers(await listMembers(trip.id));

  const share = async () => {
    setBusy(true);
    try {
      await shareTrip(trip.id);
      toast.success("Viagem na nuvem. Agora mande o link de cada pessoa.");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const run = async (task: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await task();
      if (done) toast.success(done);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const body = (() => {
    if (!cloud.enabled) {
      return <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">A nuvem não está configurada nesta instalação.</p>;
    }
    if (trip.demo) {
      return (
        <p className="rounded-xl bg-fill-4 px-4 py-3 text-subhead text-label-2">
          A viagem demonstrativa fica só neste aparelho. Crie uma viagem sua para compartilhar com o grupo.
        </p>
      );
    }

    // Participante: vê quem é e pode sair.
    if (trip.sync && !isAdmin) {
      return (
        <>
          <div className="surface flex items-center gap-3 rounded-2xl p-4">
            {me ? <PersonMark person={me} size="md" /> : <UserRound className="size-6 text-label-2" />}
            <span className="grid flex-1">
              <strong className="text-body font-semibold">{me ? `Você é ${me.name}` : "Você participa desta viagem"}</strong>
              <span className="text-footnote text-label-2">Pode lançar despesas, ver o acerto e registrar pagamentos.</span>
            </span>
          </div>
          <p className="px-1 text-footnote text-label-2">Só os administradores enviam links para outras pessoas.</p>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Sair de “${trip.name}”? Para voltar, você vai precisar de um novo link.`) && cloud.user) {
                void run(() => removeMember(trip.id, cloud.user!.id), "Você saiu da viagem.");
              }
            }}
          >
            <UserMinus />
            Sair desta viagem
          </Button>
        </>
      );
    }

    // Viagem só neste aparelho: entrar e subir para a nuvem.
    if (!trip.sync) {
      if (!cloud.user || cloud.user.isAnonymous) {
        return (
          <>
            <ShareSteps />
            <LoginPrompt intro="Primeiro, entre na sua conta (ou crie uma, de graça). Você vira o administrador da viagem." />
          </>
        );
      }
      return (
        <>
          <ShareSteps />
          <Button type="button" variant="tinted" size="lg" onClick={share} disabled={busy}>
            <Cloud />
            {busy ? "Enviando para a nuvem…" : "Compartilhar viagem"}
          </Button>
          <p className="px-1 text-footnote text-label-2">Você continua com acesso a tudo, inclusive sem internet.</p>
        </>
      );
    }

    // Administrador de uma viagem na nuvem.
    return (
      <>
        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Link de cada pessoa</span>
          <ul className="surface overflow-hidden rounded-2xl">
            {people.map((person) => {
              const member = members?.find((item) => item.participant_id === person.id);
              return (
                <li key={person.id} className="border-b border-separator last:border-0">
                  <button
                    type="button"
                    onClick={() => openEditor({ kind: "person-detail", personId: person.id })}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill-4"
                  >
                    <PersonMark person={person} />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-body">{person.name}</span>
                      <span className="truncate text-footnote text-label-2">
                        {member ? (member.email ?? "Entrou pelo link") : "Ainda não entrou"}
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-label-3" />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="px-4 text-footnote text-label-2">Toque numa pessoa para copiar, compartilhar ou trocar o link dela.</p>
        </div>

        {owner && (
          <div className="grid gap-1.5">
            <span className="px-4 text-footnote font-semibold text-label-2">Convidar administrador</span>
            <div className="surface grid gap-3 rounded-2xl p-4">
              <p className="text-footnote text-label-2">Quem entra por este convite (com e-mail) vê e edita tudo, como você.</p>
              {invite ? (
                <>
                  <p className="rounded-lg bg-fill-4 px-3 py-2 font-mono text-caption1 break-all">{invite}</p>
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={invite} label="Copiar convite" message="Convite copiado." />
                    <ShareButton title={`RachaTrip · ${trip.name}`} text={`Convite para administrar a viagem “${trip.name}” no RachaTrip:`} url={invite} />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm("Gerar um novo convite? O atual para de funcionar (quem já entrou continua).")) {
                        void run(async () => setInvite(await rotateAdminInvite(trip.id)), "Novo convite gerado.");
                      }
                    }}
                    className="flex items-center gap-1.5 justify-self-start text-footnote font-semibold text-debit"
                  >
                    <RefreshCw className="size-3.5" />
                    Gerar novo convite
                  </button>
                </>
              ) : (
                <Button type="button" variant="soft" disabled={busy} onClick={() => run(async () => setInvite(await adminInviteLink(trip.id)))}>
                  <ShieldCheck />
                  Mostrar convite
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-1.5">
          <span className="px-4 text-footnote font-semibold text-label-2">Quem tem acesso</span>
          <ul className="surface overflow-hidden rounded-2xl">
            {members === undefined && <li className="px-4 py-3 text-footnote text-label-2">Carregando…</li>}
            {members?.length === 0 && <li className="px-4 py-3 text-footnote text-label-2">Não foi possível carregar agora (precisa de internet).</li>}
            {members?.map((member) => {
              const person = trip.participants.find((item) => item.id === member.participant_id);
              const self = member.user_id === cloud.user?.id;
              return (
                <li key={member.user_id} className="flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2 last:border-0">
                  {member.role === "owner" ? (
                    <Crown className="size-5 shrink-0 text-[var(--sys-orange)]" />
                  ) : member.role === "admin" ? (
                    <ShieldCheck className="size-5 shrink-0 text-tint-text" />
                  ) : (
                    <UserRound className="size-5 shrink-0 text-label-2" />
                  )}
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-subhead font-semibold">
                      {member.email ?? (person ? `${person.name} (link)` : "Acesso pelo link")}
                      {self ? " · você" : ""}
                    </span>
                    <span className="truncate text-footnote text-label-2">
                      {roleLabel[member.role]}
                      {person && member.email ? ` · ${firstName(person.name)}` : ""}
                    </span>
                  </span>
                  {owner && !self && member.role !== "owner" && (
                    <>
                      {!member.is_anonymous && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await setMemberRole(trip.id, member.user_id, member.role === "admin" ? "participant" : "admin");
                              await reloadMembers();
                            }, "Papel alterado.")
                          }
                        >
                          {member.role === "admin" ? "Tirar admin" : "Tornar admin"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="destructive"
                        aria-label="Remover acesso"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Remover o acesso desta pessoa? Para tirar de vez, gere um novo link para ela.")) {
                            void run(async () => {
                              await removeMember(trip.id, member.user_id);
                              await reloadMembers();
                            }, "Acesso removido.");
                          }
                        }}
                      >
                        <UserMinus />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </>
    );
  })();

  return (
    <Sheet open={sheet.open} onOpenChange={sheet.onOpenChange} title="Compartilhar viagem" description={trip.name} submitLabel="" onSubmit={() => undefined} readOnly>
      {body}
    </Sheet>
  );
}

function ShareSteps() {
  const steps = [
    "A viagem vai para a nuvem e continua funcionando sem internet.",
    "Cada pessoa recebe um link só dela, sem precisar criar conta.",
    "Pelo link, ela acompanha o saldo, lança despesas e registra o que pagou.",
  ];
  return (
    <ol className="surface grid gap-3 rounded-2xl p-4">
      {steps.map((step, index) => (
        <li key={step} className="flex gap-3 text-subhead">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-tint-soft text-footnote font-bold text-tint-text">{index + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  );
}
