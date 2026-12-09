"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { downloadCsv } from "@/lib/csv";
import { summarize, type Summary } from "@/lib/finance";
import { activeTrip, type Result } from "@/lib/trip-actions";
import { commit, useTripStore } from "@/lib/trip-store";
import type { AppState, Participant, Trip } from "@/lib/types";
import { useSettlement, type Settlement } from "@/lib/use-settlement";

export type Editor =
  | { kind: "trip"; tripId?: string }
  | { kind: "person"; personId?: string; continueExpense?: boolean }
  | { kind: "expense"; expenseId?: string }
  | { kind: "delete-expense"; expenseId: string }
  | { kind: "delete-person"; personId: string }
  | { kind: "trips" };

interface RachaTripValue {
  state: AppState;
  trip: Trip;
  report: Summary<Participant>;
  settlement: Settlement;
  retrySettlement: () => void;
  savedLocally: boolean;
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
  const [editor, setEditor] = useState<Editor | null>(null);

  const trip = snapshot ? activeTrip(snapshot.state) : null;
  const report = useMemo(() => (trip ? summarize(trip.participants, trip.expenses) : null), [trip]);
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

  const value = useMemo<RachaTripValue | null>(
    () =>
      snapshot && trip && report
        ? {
            state: snapshot.state,
            trip,
            report,
            settlement,
            retrySettlement: retry,
            savedLocally: snapshot.savedLocally,
            apply,
            editor,
            openEditor: setEditor,
            closeEditor: () => setEditor(null),
            exportSummary,
          }
        : null,
    [snapshot, trip, report, settlement, retry, apply, editor, exportSummary],
  );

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
