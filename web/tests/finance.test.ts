// Testes trazidos de `tests/finance.test.mjs`, agora contra a versão TypeScript.
import assert from "node:assert/strict";
import test from "node:test";
import { demoTrip } from "../src/lib/demo.ts";
import { minimumTransfers, parseAmount, splitEqually, summarize, type Transfer } from "../src/lib/finance.ts";

test("accepts Brazilian amounts and decimal keyboards without losing cents", () => {
  for (const [input, expected] of [
    ["1.450,99", 145099], ["120,01", 12001], ["12.99", 1299],
    ["5,2", 520], ["R$ 1.200", 120000], ["0,01", 1],
    ["-4,00", null], ["0", null], ["2,045", null], ["1.23,45", null],
    ["1000000000", null], ["1e6", null], ["", null],
  ] as const) assert.equal(parseAmount(input), expected, input);
});

test("allocates remainder cents deterministically and preserves the total", () => {
  assert.deepEqual(splitEqually(10000, ["a", "b", "c"]), [
    { id: "a", cents: 3334 }, { id: "b", cents: 3333 }, { id: "c", cents: 3333 },
  ]);
  assert.deepEqual(splitEqually(1, ["a", "b"]), [{ id: "a", cents: 1 }, { id: "b", cents: 0 }]);
  assert.deepEqual(splitEqually(50, ["c"]), [{ id: "c", cents: 50 }]);
  assert.throws(() => splitEqually(100, []));
  assert.throws(() => splitEqually(100, ["a", "a"]));
});

test("a payer outside the split gets full credit and uninvolved people owe zero", () => {
  const people = ["a", "b", "c", "d"].map((id) => ({ id }));
  const expenses = [{ cents: 10001, payerId: "a", participantIds: ["b", "c"], category: "food" }];
  const report = summarize(people, expenses);
  assert.equal(report.total, 10001);
  assert.equal(report.categories.get("food"), 10001);
  assert.deepEqual(report.people.map((person) => person.balance), [10001, -5001, -5000, 0]);
  assert.deepEqual(minimumTransfers(report.people), [
    { from: "b", to: "a", cents: 5001 },
    { from: "c", to: "a", cents: 5000 },
  ]);
});

test("editing a payer, amount and split recomputes the full report", () => {
  const people = ["a", "b", "c"].map((id) => ({ id }));
  const record = { cents: 1800, payerId: "a", participantIds: ["a", "c"], category: "food" };
  assert.deepEqual(summarize(people, [record]).people.map((person) => person.balance), [900, 0, -900]);
  const edited = { ...record, cents: 2501, payerId: "c", participantIds: ["b"], category: "other" };
  const report = summarize(people, [edited]);
  assert.deepEqual(report.people.map((person) => person.balance), [0, -2501, 2501]);
  assert.deepEqual(minimumTransfers(report.people), [{ from: "b", to: "c", cents: 2501 }]);
});

const balances = (values: number[]) => values.map((balance, index) => ({ id: "p" + index, balance }));

function checkSettlement(people: { id: string; balance: number }[], transfers: Transfer[], expectedCount: number) {
  assert.equal(transfers.length, expectedCount);
  const initial = new Map(people.map((person) => [person.id, person.balance]));
  const updated = new Map(initial);
  const pairs = new Set<string>();
  for (const { from, to, cents } of transfers) {
    assert.ok(Number.isSafeInteger(cents) && cents > 0);
    assert.ok(initial.get(from)! < 0 && initial.get(to)! > 0);
    assert.ok(!pairs.has(from + ":" + to));
    pairs.add(from + ":" + to);
    updated.set(from, updated.get(from)! + cents);
    updated.set(to, updated.get(to)! - cents);
  }
  assert.ok([...updated.values()].every((value) => value === 0));
}

test("minimum uses disconnected exact groups even when biggest-first is suboptimal", () => {
  const people = balances([800, 700, 600, -1300, -500, -300, 0]);
  checkSettlement(people, minimumTransfers(people), 4);
  checkSettlement(balances([11, -11, 5, -5]), minimumTransfers(balances([11, -11, 5, -5])), 2);
  assert.deepEqual(minimumTransfers(balances([0, 0])), []);
  assert.throws(() => minimumTransfers(balances([3, -2])));
});

// Independent oracle: try each debtor–creditor edge that clears at least
// one of its endpoints. An optimal acyclic settlement always has a leaf.
function exhaustiveMinimum(values: number[], memo = new Map<string, number>()): number {
  const active = values.filter(Boolean).sort((a, b) => a - b);
  if (!active.length) return 0;
  const key = active.join(",");
  const cached = memo.get(key);
  if (cached !== undefined) return cached;
  let best = active.length - 1;
  for (let debit = 0; active[debit] < 0; debit++) {
    for (let credit = active.length - 1; active[credit] > 0; credit--) {
      const amount = Math.min(-active[debit], active[credit]);
      const remaining = [...active];
      remaining[debit] += amount;
      remaining[credit] -= amount;
      best = Math.min(best, 1 + exhaustiveMinimum(remaining, memo));
    }
  }
  memo.set(key, best);
  return best;
}

test("matches an exhaustive minimum for 500 reproducible generated balance sets", () => {
  let seed = 45237;
  const random = (max: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed % max;
  };
  for (let trial = 0; trial < 500; trial++) {
    const values = Array.from({ length: 2 + random(7) }, () => random(20) - 10);
    values.push(-values.reduce((sum, value) => sum + value, 0));
    const people = balances(values);
    checkSettlement(people, minimumTransfers(people), exhaustiveMinimum(values));
  }
});

test("the demonstration includes partial splits and its figures reconcile", () => {
  const report = summarize(demoTrip.participants, demoTrip.expenses);
  assert.equal(report.total, 146840);
  assert.deepEqual(report.people.map((person) => person.balance), [42289, -3861, -20369, -18059]);
  checkSettlement(report.people, minimumTransfers(report.people), 3);
});
