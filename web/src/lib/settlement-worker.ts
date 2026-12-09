// Calcula o acerto fora da thread da interface. Usado quando há mais de
// 12 pessoas com saldo diferente de zero, porque a busca exata cresce rápido.
import { minimumTransfers, type BalanceEntry } from "./finance.ts";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<BalanceEntry[]>) => void) | null;
  postMessage(message: unknown): void;
};

scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ transfers: minimumTransfers(data) });
  } catch {
    scope.postMessage({ error: true });
  }
};
