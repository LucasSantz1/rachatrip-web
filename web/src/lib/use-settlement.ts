"use client";

import { useEffect, useMemo, useState } from "react";
import { minimumTransfers, type BalanceEntry, type Transfer } from "./finance.ts";

/** Acima deste número de saldos ativos o cálculo vai para o Web Worker. */
export const WORKER_THRESHOLD = 12;

export type Settlement =
  | { status: "ready"; transfers: Transfer[] }
  | { status: "computing"; transfers: null }
  | { status: "failed"; transfers: null };

interface WorkerResult {
  key: string;
  transfers: Transfer[] | null;
}

export function useSettlement(people: readonly BalanceEntry[]) {
  const active = useMemo(
    () => people.filter((person) => person.balance).map(({ id, balance }) => ({ id, balance })),
    [people],
  );
  const key = useMemo(() => JSON.stringify(active), [active]);
  const useWorker = active.length > WORKER_THRESHOLD;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<WorkerResult | null>(null);

  const inline = useMemo(() => (useWorker ? null : minimumTransfers(active)), [active, useWorker]);

  useEffect(() => {
    if (!useWorker) return;
    let worker: Worker | null = null;
    const finish = (transfers: Transfer[] | null) => {
      worker?.terminate();
      worker = null;
      setResult({ key, transfers });
    };
    try {
      worker = new Worker(new URL("./settlement-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<{ transfers?: Transfer[] }>) => finish(data.transfers ?? null);
      worker.onerror = () => finish(null);
      worker.postMessage(active);
    } catch {
      queueMicrotask(() => finish(null));
    }
    return () => worker?.terminate();
  }, [active, key, useWorker, attempt]);

  let settlement: Settlement;
  if (inline) settlement = { status: "ready", transfers: inline };
  else if (result?.key !== key) settlement = { status: "computing", transfers: null };
  else if (result.transfers) settlement = { status: "ready", transfers: result.transfers };
  else settlement = { status: "failed", transfers: null };

  const retry = () => {
    setResult(null);
    setAttempt((value) => value + 1);
  };
  return { settlement, retry };
}
