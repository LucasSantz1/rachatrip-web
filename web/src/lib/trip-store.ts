"use client";

import { useSyncExternalStore } from "react";
import { readStoredState, restore, STORAGE_KEY, writeStoredState } from "./storage.ts";
import type { AppState } from "./types.ts";

export interface StoreSnapshot {
  state: AppState;
  savedLocally: boolean;
}

// O estado vive fora do React para poder ser lido só no navegador.
// No HTML estático gerado pelo build, `getServerSnapshot` devolve null e a
// tela mostra um esqueleto; logo após a montagem o React troca para o
// snapshot do cliente, lido do localStorage.
let snapshot: StoreSnapshot | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function load(): StoreSnapshot {
  snapshot ??= readStoredState();
  return snapshot;
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY || !snapshot) return;
  // Outra aba salvou: recarrega e mantém a viagem aberta, se ela ainda existir.
  const activeId = snapshot.state.activeId;
  let next: AppState;
  try {
    next = restore(event.newValue);
  } catch {
    return;
  }
  if (next.trips.some((item) => item.id === activeId)) next = { ...next, activeId };
  snapshot = { ...snapshot, state: next };
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

/** Grava o novo estado. Devolve false se o navegador bloqueou o armazenamento. */
export function commit(next: AppState): boolean {
  const savedLocally = writeStoredState(next);
  snapshot = { state: next, savedLocally };
  emit();
  return savedLocally;
}

export function useTripStore(): StoreSnapshot | null {
  return useSyncExternalStore(subscribe, load, () => null);
}
