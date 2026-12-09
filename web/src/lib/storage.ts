import { demoTrip } from "./demo.ts";
import type { AppState } from "./types.ts";

/**
 * Mesma chave da versão original. O localStorage é ligado à origem
 * (protocolo + domínio + porta): se o site mudar de endereço, os dados
 * gravados no endereço antigo não aparecem no novo.
 */
export const STORAGE_KEY = "rachatrip.web.v1";

export function initialState(): AppState {
  return { activeId: demoTrip.id, trips: [structuredClone(demoTrip)] };
}

/** Lê o JSON salvo. Sem viagens salvas, começa pela demonstração. */
export function restore(raw: string | null): AppState {
  const data = raw ? (JSON.parse(raw) as Partial<AppState> | null) : null;
  return data?.trips?.length ? (data as AppState) : initialState();
}

export function readStoredState(): { state: AppState; savedLocally: boolean } {
  try {
    return { state: restore(window.localStorage.getItem(STORAGE_KEY)), savedLocally: true };
  } catch {
    return { state: initialState(), savedLocally: false };
  }
}

export function writeStoredState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
