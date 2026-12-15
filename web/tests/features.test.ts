// Rateios por valor, percentual e peso; pagamentos do acerto; caixinha;
// moedas estrangeiras e Pix copia e cola.
import assert from "node:assert/strict";
import test from "node:test";
import { convertToCents, normalizeRate, parseForeignAmount } from "../src/lib/currency.ts";
import { computeShares, minimumTransfers, splitByWeights, summarize } from "../src/lib/finance.ts";
import { crc16, normalizePixKey, pixPayload } from "../src/lib/pix.ts";
import { createTrip } from "../src/lib/trip-actions.ts";

test("weights and percentages use the largest remainder and always close the total", () => {
  assert.deepEqual(splitByWeights(1000, ["a", "b", "c"], [1, 1, 1]), [
    { id: "a", cents: 334 }, { id: "b", cents: 333 }, { id: "c", cents: 333 },
  ]);
  // Criança paga meia: pesos 2, 2, 1.
  assert.deepEqual(splitByWeights(10001, ["a", "b", "c"], [2, 2, 1]).map((share) => share.cents), [4001, 4000, 2000]);
  assert.deepEqual(
    computeShares({ cents: 999, participantIds: ["a", "b"], splitMode: "percent", splitValues: [6667, 3333] }).map((share) => share.cents),
    [666, 333],
  );
  assert.throws(() => computeShares({ cents: 100, participantIds: ["a", "b"], splitMode: "percent", splitValues: [5000, 4000] }));
  assert.throws(() => splitByWeights(100, ["a", "b"], [0, 0]));
  let seed = 7;
  const random = (max: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed % max;
  };
  for (let trial = 0; trial < 2000; trial++) {
    const ids = Array.from({ length: 1 + random(8) }, (_, index) => "p" + index);
    const weights = ids.map(() => random(7));
    if (!weights.some(Boolean)) weights[0] = 1;
    const cents = 1 + random(1_000_000);
    const shares = splitByWeights(cents, ids, weights);
    assert.equal(shares.reduce((sum, share) => sum + share.cents, 0), cents);
    shares.forEach((share, index) => {
      const exact = (cents * weights[index]) / weights.reduce((sum, weight) => sum + weight, 0);
      assert.ok(Math.abs(share.cents - exact) < 1, "each share is within one cent of the exact value");
    });
  }
});

test("fixed amounts per person must add up to the expense", () => {
  assert.deepEqual(computeShares({ cents: 1000, participantIds: ["a", "b"], splitMode: "amounts", splitValues: [700, 300] }), [
    { id: "a", cents: 700 }, { id: "b", cents: 300 },
  ]);
  assert.throws(() => computeShares({ cents: 1000, participantIds: ["a", "b"], splitMode: "amounts", splitValues: [700, 200] }));
});

test("confirmed payments reduce what is left to settle; pending ones don't", () => {
  const people = ["ana", "bruno", "clara"].map((id) => ({ id }));
  const expenses = [{ cents: 9000, payerId: "ana", participantIds: ["ana", "bruno", "clara"], category: "food" }];
  const before = summarize(people, expenses);
  assert.deepEqual(minimumTransfers(before.people), [
    { from: "bruno", to: "ana", cents: 3000 },
    { from: "clara", to: "ana", cents: 3000 },
  ]);
  const after = summarize(people, expenses, [
    { fromId: "bruno", toId: "ana", cents: 3000, status: "confirmed" },
    { fromId: "clara", toId: "ana", cents: 1000, status: "confirmed" },
    { fromId: "clara", toId: "ana", cents: 2000, status: "pending" },
  ]);
  assert.deepEqual(after.people.map((person) => [person.sent, person.received, person.balance]), [
    [0, 4000, 2000],
    [3000, 0, 0],
    [1000, 0, -2000],
  ]);
  assert.deepEqual(minimumTransfers(after.people), [{ from: "clara", to: "ana", cents: 2000 }]);
});

test("a group fund (caixinha) behaves like a participant: deposits in, expenses out, leftovers back", () => {
  const people = ["ana", "bruno", "fund"].map((id) => ({ id }));
  const deposits = [
    { fromId: "ana", toId: "fund", cents: 10000, status: "confirmed" as const },
    { fromId: "bruno", toId: "fund", cents: 10000, status: "confirmed" as const },
  ];
  const expenses = [{ cents: 16000, payerId: "fund", participantIds: ["ana", "bruno"], category: "food" }];
  const report = summarize(people, expenses, deposits);
  assert.deepEqual(report.people.map((person) => person.balance), [2000, 2000, -4000]);
  assert.deepEqual(minimumTransfers(report.people), [
    { from: "fund", to: "ana", cents: 2000 },
    { from: "fund", to: "bruno", cents: 2000 },
  ]);
});

test("foreign currency amounts convert to reais with exact rounding", () => {
  assert.equal(parseForeignAmount("12,34", "USD"), 1234);
  assert.equal(parseForeignAmount("US$ 1.234,5", "USD"), 123450);
  assert.equal(parseForeignAmount("15000", "CLP"), 15000);
  assert.equal(parseForeignAmount("15000,5", "CLP"), null);
  assert.equal(normalizeRate("5,4321"), "5.4321");
  assert.equal(normalizeRate("0"), null);
  assert.equal(convertToCents(1234, "USD", "5.4321"), 6703); // 12,34 × 5,4321 = 67,032114
  assert.equal(convertToCents(15000, "CLP", "0.0058"), 8700); // 15.000 × 0,0058 = 87,00
  assert.equal(convertToCents(1, "USD", "0.5"), 1); // 0,005 arredonda para 0,01
});

test("Pix: CRC16, key detection and payload", () => {
  assert.equal(crc16("123456789"), "29B1");
  // Exemplo do manual do BR Code do Banco Central.
  assert.equal(
    crc16("00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304"),
    "1D3D",
  );
  assert.deepEqual(normalizePixKey("ana@exemplo.com"), { type: "email", key: "ana@exemplo.com" });
  assert.deepEqual(normalizePixKey("529.982.247-25"), { type: "cpf", key: "52998224725" });
  assert.deepEqual(normalizePixKey("(18) 99876-5432"), { type: "phone", key: "+5518998765432" });
  assert.equal(normalizePixKey("abc"), null);
  const payload = pixPayload({
    key: "123e4567-e12b-12d1-a456-426655440000",
    name: "Fulano de Tal",
    city: "BRASILIA",
  });
  assert.equal(
    payload,
    "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304" +
      crc16(
        "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304",
      ),
  );
  const withAmount = pixPayload({ key: "ana@exemplo.com", name: "Ana Costa", cents: 20369 });
  assert.match(withAmount, /5406203\.69/);
  assert.equal(withAmount.slice(-4), crc16(withAmount.slice(0, -4)));
});

test("orçamento da viagem e por categoria", () => {
  const empty = { activeId: "", trips: [] };
  const created = createTrip(empty, {
    name: "Serra",
    destination: "",
    startDate: "",
    endDate: "",
    budget: "3.000,00",
    categoryBudgets: { food: "1.200", lodging: "" },
  });
  assert.equal(created.error, undefined);
  const trip = created.state!.trips[0];
  assert.equal(trip.budgetCents, 300000);
  assert.deepEqual(trip.categoryBudgets, { food: 120000 });

  const invalid = createTrip(empty, { name: "Serra", destination: "", startDate: "", endDate: "", categoryBudgets: { food: "abc" } });
  assert.match(invalid.error ?? "", /Alimentação/);
});

test("celular e lembrete pelo WhatsApp", async () => {
  const { normalizePhone } = await import("../src/lib/trip-actions.ts");
  const { reminderText, whatsappUrl, formatPhone } = await import("../src/lib/reminder.ts");
  assert.equal(normalizePhone("(18) 99999-1234"), "18999991234");
  assert.equal(normalizePhone("+55 18 99999-1234"), "18999991234");
  assert.equal(normalizePhone("18 3222-1234"), "1832221234");
  assert.equal(normalizePhone("123"), null);
  assert.equal(formatPhone("18999991234"), "(18) 99999-1234");

  const bruno = { id: "b", name: "Bruno Lima", color: 1, phone: "18999991234" };
  const ana = { id: "a", name: "Ana Costa", color: 0, pixKey: "ana@pix.com" };
  const text = reminderText({ tripName: "Floripa", from: bruno, to: ana, cents: 3861 });
  assert.match(text, /^Oi Bruno, faltam R\$\s38,61 para Ana na viagem “Floripa”\./);
  assert.match(text, /Pix copia e cola de Ana:\n000201/);
  assert.match(whatsappUrl(text, bruno.phone), /^https:\/\/wa\.me\/5518999991234\?text=Oi%20Bruno/);
  assert.match(whatsappUrl("x"), /^https:\/\/wa\.me\/\?text=x$/);
});

test("alerta de orçamento só quando cruza 80% ou 100%", async () => {
  const { budgetAlert } = await import("../src/lib/budget.ts");
  const base = { id: "t", name: "T", participants: [], payments: [], attachments: [], categoryBudgets: { food: 10000 }, budgetCents: 100000 };
  const expense = (id: string, cents: number) => ({ id, description: id, cents, category: "food" as const, date: "2027-01-01", payerId: "a", participantIds: ["a"] });
  const before = { ...base, expenses: [expense("1", 7000)] };
  const near = { ...base, expenses: [expense("1", 7000), expense("2", 1500)] };
  const over = { ...base, expenses: [...near.expenses, expense("3", 2000)] };
  assert.match(budgetAlert(before, near, "food")!.message, /85% do orçamento/);
  assert.equal(budgetAlert(before, near, "food")!.tone, "info");
  assert.match(budgetAlert(near, over, "food")!.message, /passou do orçamento/);
  assert.equal(budgetAlert(over, { ...over, expenses: [...over.expenses, expense("4", 100)] }, "food"), null, "no repeat once over");
});
