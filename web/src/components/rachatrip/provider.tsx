"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { canEditRecord, isTripAdmin, startCloud, useCloud, type CloudStatus } from "@/lib/cloud";
import { downloadCsv } from "@/lib/csv";
import { summarize, type Summary } from "@/lib/finance";
import { registerServiceWorker } from "@/lib/pwa";
import { activeTrip, type Result } from "@/lib/trip-actions";
import { commit, useTripStore } from "@/lib/trip-store";
import type { AppState, Participant, Trip } from "@/lib/types";
import { useSettlement, type Settlement } from "@/lib/use-settlement";

export type Editor =
  | { kind: "trip"; tripId?: string }
  | { kind: "person"; personId?: string; continueExpense?: boolean }
  | { kind: "person-detail"; personId: string }
  | { kind: "expense"; expenseId?: string }
  | { kind: "payment"; paymentId?: string; fromId?: string; toId?: string; cents?: number }
  | { kind: "pix"; fromId: string; toId: string; cents: number }
  | { kind: "delete-expense"; expenseId: string }
  | { kind: "delete-person"; personId: string }
  | { kind: "delete-payment"; paymentId: string }
  | { kind: "share" }
  | { kind: "account" }
  | { kind: "history" }
  | { kind: "reminders" }
  | { kind: "trips" };

interface RachaTripValue {
  state: AppState;
  trip: Trip;
  report: Summary<Participant>;
  settlement: Settlement;
  retrySettlement: () => void;
  savedLocally: boolean;
  cloud: CloudStatus;
  /** Administrador da viagem (ou viagem só local). */
  isAdmin: boolean;
  /** Quem a pessoa deste aparelho é na viagem (viagens da nuvem). */
  me?: Participant;
  canEdit: (record: { createdBy?: string }) => boolean;
  /** Aplica o resultado de uma ação. Devolve a mensagem de erro, se houver. */
  apply: (result: Result, message?: string) => string | undefined;
  editor: Editor | null;
  openEditor: (editor: Editor) => void;
  closeEditor: () => void;
  exportSummary: () => void;
}

const Context = createContext<RachaTripValue | null>(null);
const ReadyContext = createContext(false);

const EMPTY_PEOPLE: never[] = [];

export function notify(message: string, savedLocally = true) {
  toast.success(savedLocally ? message : "Alterações mantidas nesta sessão. O navegador bloqueou o armazenamento.");
}

export function RachaTripProvider({ children }: { children: ReactNode }) {
  const snapshot = useTripStore();
  const cloud = useCloud();
  const [editor, setEditor] = useState<Editor | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    startCloud();
    registerServiceWorker();
  }, [snapshot]);

  const trip = snapshot ? activeTrip(snapshot.state) : null;
  const report = useMemo(
    () => (trip ? summarize(trip.participants, trip.expenses, trip.payments ?? []) : null),
    [trip],
  );
  const { settlement, retry } = useSettlement(report?.people ?? EMPTY_PEOPLE);

  const apply = useCallback((result: Result, message?: string) => {
    if (result.error !== undefined) return result.error;
    const saved = commit(result.state);
    if (message) notify(message, saved);
    return undefined;
  }, []);

  const exportSummary = useCallback(() => {
    if (!trip || !report || settlement.status !== "ready") return;
    downloadCsv(trip, report, settlement.transfers);
    notify("Resumo exportado.");
  }, [trip, report, settlement]);

  const userId = cloud.user?.id;
  const value = useMemo<RachaTripValue | null>(() => {
    if (!snapshot || !trip || !report) return null;
    const admin = isTripAdmin(trip);
    return {
      state: snapshot.state,
      trip,
      report,
      settlement,
      retrySettlement: retry,
      savedLocally: snapshot.savedLocally,
      cloud,
      isAdmin: admin,
      me: trip.sync?.myParticipantId ? trip.participants.find((person) => person.id === trip.sync?.myParticipantId) : undefined,
      canEdit: (record) => canEditRecord(trip, record, userId),
      apply,
      editor,
      openEditor: setEditor,
      closeEditor: () => setEditor(null),
      exportSummary,
    };
  }, [snapshot, trip, report, settlement, retry, cloud, userId, apply, editor, exportSummary]);

  return (
    <ReadyContext.Provider value={value !== null}>
      <Context.Provider value={value}>{children}</Context.Provider>
    </ReadyContext.Provider>
  );
}

/** True depois que o localStorage foi lido no navegador. */
export const useRachaTripReady = () => useContext(ReadyContext);

export function useRachaTrip(): RachaTripValue {
  const value = useContext(Context);
  if (!value) throw new Error("useRachaTrip só pode ser usado depois que os dados carregarem.");
  return value;
}
