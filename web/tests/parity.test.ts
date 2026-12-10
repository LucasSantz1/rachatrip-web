// Paridade com a versão original (`dist/`). Enquanto as duas versões
// convivem, este teste garante que a migração não mudou nenhum centavo:
// mesmas leituras de valores, mesmos rateios, mesmos saldos e as mesmas
// transferências, na mesma ordem. Pode ser apagado quando `dist/` sair.
import assert from "node:assert/strict";
import test from "node:test";
import * as legacy from "../../dist/finance.mjs";
import { demoTrip as legacyDemo } from "../../dist/demo.mjs";
import { demoTrip } from "../src/lib/demo.ts";
import { minimumTransfers, parseAmount, splitEqually, summarize } from "../src/lib/finance.ts";

// A versão nova acrescenta "sent" e "received" (pagamentos do acerto).
// Sem pagamentos os dois são zero, e o resto precisa ser idêntico.
const original = <T extends { sent: number; received: number }>(people: T[]) =>
  people.map(({ sent, received, ...rest }) => {
    assert.equal(sent, 0);
    assert.equal(received, 0);
    return rest;
  });

function generator(seed: number) {
  return (max: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed % max;
  };
}

test("the Florianópolis demo is identical and settles the same way", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(demoTrip)), JSON.parse(JSON.stringify(legacyDemo)));
  const before = legacy.summarize(legacyDemo.participants, legacyDemo.expenses);
  const after = summarize(demoTrip.participants, demoTrip.expenses);
  assert.equal(after.total, before.total);
  assert.deepEqual(original(after.people), before.people);
  assert.deepEqual([...after.categories], [...before.categories]);
  assert.deepEqual(minimumTransfers(after.people), legacy.minimumTransfers(before.people));
});

test("parseAmount reads 5,000 generated inputs exactly like the original", () => {
  const random = generator(7);
  const pieces = ["", "R$ ", "R$", " ", "0", "1", "2", "9", ".", ",", "00", "000", "-", "e", "12", "345"];
  for (let trial = 0; trial < 5000; trial++) {
    const input = Array.from({ length: 1 + random(7) }, () => pieces[random(pieces.length)]).join("");
    assert.equal(parseAmount(input), legacy.parseAmount(input), JSON.stringify(input));
  }
});

test("splits, balances and transfers match the original on 1,500 random trips", () => {
  const random = generator(2026);
  for (let trial = 0; trial < 1500; trial++) {
    const people = Array.from({ length: 1 + random(9) }, (_, index) => ({ id: "p" + index, name: "P" + index }));
    const expenses = Array.from({ length: random(9) }, () => {
      const shuffled = [...people].sort(() => random(3) - 1);
      const participantIds = shuffled.slice(0, 1 + random(people.length)).map((person) => person.id);
      const cents = 1 + random(random(2) ? 100 : 500_000);
      assert.deepEqual(splitEqually(cents, participantIds), legacy.splitEqually(cents, participantIds));
      return {
        cents,
        payerId: people[random(people.length)].id,
        participantIds,
        category: ["food", "lodging", "other"][random(3)],
      };
    });
    const before = legacy.summarize(people, expenses);
    const after = summarize(people, expenses);
    assert.equal(after.total, before.total);
    assert.deepEqual(original(after.people), before.people);
    assert.deepEqual([...after.categories], [...before.categories]);
    const active = after.people.filter((person) => person.balance);
    assert.deepEqual(minimumTransfers(active), legacy.minimumTransfers(active));
  }
});
