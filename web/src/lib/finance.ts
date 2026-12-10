// Regras financeiras do RachaTrip. Todos os valores são centavos inteiros.
// Este arquivo é a versão TypeScript de `dist/finance.mjs` e precisa
// produzir exatamente os mesmos resultados (veja tests/parity.test.ts).

export const MAX_EXPENSE_CENTS = 99_999_999_999;

export interface Share {
  id: string;
  cents: number;
}

export interface Transfer {
  from: string;
  to: string;
  cents: number;
}

export interface BalanceEntry {
  id: string;
  balance: number;
}

/** Como uma despesa é dividida. Sem valor, vale "equal" (como na versão original). */
export type SplitMode = "equal" | "amounts" | "percent" | "weights";

export interface ExpenseLike {
  cents: number;
  payerId: string;
  participantIds: string[];
  category: string;
  splitMode?: SplitMode;
  /**
   * Um valor por participante, na mesma ordem de `participantIds`:
   * centavos ("amounts"), centésimos de ponto percentual, somando 10000
   * ("percent"), ou pesos inteiros ("weights").
   */
  splitValues?: number[];
}

/** Pagamento do acerto. Só os confirmados mudam os saldos. */
export interface PaymentLike {
  fromId: string;
  toId: string;
  cents: number;
  status?: "pending" | "confirmed";
}

export type PersonSummary<P> = P & {
  /** Total das despesas que a pessoa pagou. */
  paid: number;
  /** Soma das cotas da pessoa nas despesas. */
  share: number;
  /** Pagamentos do acerto confirmados que a pessoa fez. */
  sent: number;
  /** Pagamentos do acerto confirmados que a pessoa recebeu. */
  received: number;
  /** paid − share + sent − received: positivo recebe, negativo paga. */
  balance: number;
};

export interface Summary<P> {
  total: number;
  people: PersonSummary<P>[];
  categories: Map<string, number>;
}

/** Lê "1.450,99", "120,01", "12.99" ou "R$ 1.200" e devolve centavos, ou null. */
export function parseAmount(value: unknown): number | null {
  const input = String(value).trim().replace(/^R\$\s*/, "");
  let decimal = input;
  if (input.includes(",")) {
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(input)) return null;
    decimal = input.replaceAll(".", "").replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(input)) {
    decimal = input.replaceAll(".", "");
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(decimal)) return null;

  const [whole, fraction = ""] = decimal.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents > 0 && cents <= MAX_EXPENSE_CENTS ? cents : null;
}

/** Divide em partes iguais; os centavos restantes vão para os primeiros da lista. */
export function splitEqually(cents: number, participantIds: readonly string[]): Share[] {
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new RangeError("A despesa deve ser maior que zero.");
  }
  if (!participantIds.length || new Set(participantIds).size !== participantIds.length) {
    throw new RangeError("Escolha pelo menos um participante, sem duplicatas.");
  }

  const share = Math.floor(cents / participantIds.length);
  const remainder = cents % participantIds.length;
  return participantIds.map((id, index) => ({
    id,
    cents: share + Number(index < remainder),
  }));
}

/**
 * Divide por pesos com o método do maior resto: cada um recebe a parte
 * inteira e os centavos que sobram vão para os maiores restos (empate: quem
 * vem primeiro na lista). O total sempre fecha.
 */
export function splitByWeights(cents: number, participantIds: readonly string[], weights: readonly number[]): Share[] {
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new RangeError("A despesa deve ser maior que zero.");
  if (!participantIds.length || new Set(participantIds).size !== participantIds.length) {
    throw new RangeError("Escolha pelo menos um participante, sem duplicatas.");
  }
  if (weights.length !== participantIds.length || weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)) {
    throw new RangeError("Informe um peso inteiro para cada participante.");
  }
  const total = weights.reduce((sum, weight) => sum + BigInt(weight), 0n);
  if (total <= 0n) throw new RangeError("Os pesos precisam somar mais que zero.");
  const amount = BigInt(cents);
  const parts = weights.map((weight, index) => {
    const raw = amount * BigInt(weight);
    return { index, base: raw / total, remainder: raw % total };
  });
  let leftover = amount - parts.reduce((sum, part) => sum + part.base, 0n);
  const order = [...parts].sort((left, right) =>
    left.remainder === right.remainder ? left.index - right.index : left.remainder > right.remainder ? -1 : 1,
  );
  const extra = new Set<number>();
  for (const part of order) {
    if (leftover <= 0n) break;
    extra.add(part.index);
    leftover -= 1n;
  }
  return parts.map((part) => ({
    id: participantIds[part.index],
    cents: Number(part.base) + Number(extra.has(part.index)),
  }));
}

/** Cotas de uma despesa conforme o modo de rateio. */
export function computeShares(expense: Pick<ExpenseLike, "cents" | "participantIds" | "splitMode" | "splitValues">): Share[] {
  const { cents, participantIds, splitValues = [] } = expense;
  switch (expense.splitMode ?? "equal") {
    case "equal":
      return splitEqually(cents, participantIds);
    case "amounts": {
      if (
        splitValues.length !== participantIds.length ||
        splitValues.some((value) => !Number.isSafeInteger(value) || value < 0) ||
        splitValues.reduce((sum, value) => sum + value, 0) !== cents
      ) {
        throw new RangeError("Os valores por pessoa precisam somar o total da despesa.");
      }
      if (new Set(participantIds).size !== participantIds.length) {
        throw new RangeError("Escolha pelo menos um participante, sem duplicatas.");
      }
      return participantIds.map((id, index) => ({ id, cents: splitValues[index] }));
    }
    case "percent":
      if (splitValues.reduce((sum, value) => sum + value, 0) !== 10000) {
        throw new RangeError("Os percentuais precisam somar 100%.");
      }
      return splitByWeights(cents, participantIds, splitValues);
    case "weights":
      return splitByWeights(cents, participantIds, splitValues);
  }
}

export function summarize<P extends { id: string }>(
  participants: readonly P[],
  expenses: readonly ExpenseLike[],
  payments: readonly PaymentLike[] = [],
): Summary<P> {
  const people = new Map<string, PersonSummary<P>>(
    participants.map((person) => [person.id, { ...person, paid: 0, share: 0, sent: 0, received: 0, balance: 0 }]),
  );
  const categories = new Map<string, number>();
  let total = 0;

  for (const expense of expenses) {
    const payer = people.get(expense.payerId);
    if (!payer) throw new RangeError("Pagador ausente.");
    const shares = computeShares(expense);
    for (const share of shares) {
      const person = people.get(share.id);
      if (!person) throw new RangeError("Participante ausente.");
      person.share += share.cents;
    }
    total += expense.cents;
    if (!Number.isSafeInteger(total)) throw new RangeError("O total excedeu o limite em centavos.");
    payer.paid += expense.cents;
    categories.set(expense.category, (categories.get(expense.category) ?? 0) + expense.cents);
  }
  for (const payment of payments) {
    if (payment.status === "pending") continue;
    const from = people.get(payment.fromId);
    const to = people.get(payment.toId);
    if (!from || !to) throw new RangeError("Pagamento com participante ausente.");
    from.sent += payment.cents;
    to.received += payment.cents;
  }
  for (const person of people.values()) {
    person.balance = person.paid - person.share + person.sent - person.received;
  }
  return { total, people: [...people.values()], categories };
}

interface IndexedBalance extends BalanceEntry {
  index: number;
}

function settleGroup(group: readonly BalanceEntry[]): Transfer[] {
  const debtors = group.filter((person) => person.balance < 0);
  const creditors = group.filter((person) => person.balance > 0);
  const transfers: Transfer[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;
  let debt = -debtors[debtorIndex].balance;
  let credit = creditors[creditorIndex].balance;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const cents = Math.min(debt, credit);
    transfers.push({ from: debtors[debtorIndex].id, to: creditors[creditorIndex].id, cents });
    debt -= cents;
    credit -= cents;
    if (debt === 0) debt = -(debtors[++debtorIndex]?.balance ?? 0);
    if (credit === 0) credit = creditors[++creditorIndex]?.balance ?? 0;
  }
  return transfers;
}

function* balancedSubsets(people: readonly IndexedBalance[]): Generator<IndexedBalance[]> {
  const positiveSuffix: number[] = Array(people.length + 1).fill(0);
  const negativeSuffix: number[] = Array(people.length + 1).fill(0);
  for (let index = people.length - 1; index >= 0; index--) {
    positiveSuffix[index] = positiveSuffix[index + 1] + Math.max(0, people[index].balance);
    negativeSuffix[index] = negativeSuffix[index + 1] + Math.min(0, people[index].balance);
  }

  const selected: IndexedBalance[] = [people[0]];
  function* visit(start: number, sum: number): Generator<IndexedBalance[]> {
    if (sum === 0) {
      if (selected.length < people.length) yield [...selected];
      // A larger group containing this one can always be split into two.
      return;
    }
    if (sum + negativeSuffix[start] > 0 || sum + positiveSuffix[start] < 0) return;

    const seenBalances = new Set<number>();
    for (let index = start; index < people.length; index++) {
      const person = people[index];
      if (seenBalances.has(person.balance)) continue;
      seenBalances.add(person.balance);
      selected.push(person);
      yield* visit(index + 1, sum + person.balance);
      selected.pop();
    }
  }
  yield* visit(1, people[0].balance);
}

function makeGroups(
  people: readonly IndexedBalance[],
  memo: Map<string, IndexedBalance[][]>,
): IndexedBalance[][] {
  const key = people.map((person) => person.index).join(",");
  const cached = memo.get(key);
  if (cached) return cached;

  // Opposite pairs were already removed. Every remaining group needs at
  // least three people and at least one person of each sign.
  const positive = people.filter((person) => person.balance > 0).length;
  const upperBound = Math.min(Math.floor(people.length / 3), positive, people.length - positive);
  let best: IndexedBalance[][] = [[...people]];
  if (upperBound > 1) {
    for (const group of balancedSubsets(people)) {
      const members = new Set(group);
      const rest = people.filter((person) => !members.has(person));
      const candidate = [group, ...makeGroups(rest, memo)];
      if (candidate.length > best.length) best = candidate;
      if (best.length === upperBound) break;
    }
  }
  memo.set(key, best);
  return best;
}

/** Menor número de transferências que zera todos os saldos. */
export function minimumTransfers(balances: readonly BalanceEntry[]): Transfer[] {
  if (
    balances.some((person) => !Number.isSafeInteger(person.balance)) ||
    balances.reduce((sum, person) => sum + person.balance, 0) !== 0
  ) {
    throw new RangeError("Os saldos em centavos devem somar zero.");
  }

  const waiting = new Map<number, BalanceEntry[]>();
  const transfers: Transfer[] = [];
  for (const person of balances) {
    if (!person.balance) continue;
    const opposite = waiting.get(-person.balance)?.pop();
    if (opposite) {
      const [debtor, creditor] = person.balance < 0 ? [person, opposite] : [opposite, person];
      transfers.push({ from: debtor.id, to: creditor.id, cents: creditor.balance });
    } else {
      const bucket = waiting.get(person.balance) ?? [];
      bucket.push(person);
      waiting.set(person.balance, bucket);
    }
  }

  const unpaired: IndexedBalance[] = [...waiting.values()]
    .flat()
    .sort((left, right) => Math.abs(right.balance) - Math.abs(left.balance))
    .map((person, index) => ({ ...person, index }));
  // Any settlement graph splits into zero-sum components. A component with
  // k people needs at least k−1 payments and can be settled in k−1 or fewer.
  // Maximizing the number of zero-sum groups therefore minimizes payments.
  if (unpaired.length) {
    for (const group of makeGroups(unpaired, new Map())) transfers.push(...settleGroup(group));
  }
  return transfers;
}
