// Sincronização de ponta a ponta contra as migrações reais, num Postgres
// em WebAssembly. O "servidor" imita o que o PostgREST do Supabase faz num
// upsert e numa chamada de função.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { minimumTransfers, summarize } from "../src/lib/finance.ts";
import { applyPull, diffForSync, enqueue, fullUpload, nextCursor, push, type Mutation, type Remote } from "../src/lib/sync/engine.ts";
import type { Row, Table } from "../src/lib/sync/rows.ts";
import { createTrip, saveExpense, savePerson, type Result } from "../src/lib/trip-actions.ts";
import type { AppState, Payment } from "../src/lib/types.ts";

const migrationsDir = new URL("../../supabase/migrations/", import.meta.url);
const stub = readFileSync(new URL("./support/supabase-stub.sql", import.meta.url), "utf8");

async function server() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(stub);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), "utf8"));
  }
  return db;
}

interface User {
  id: string;
  anon: boolean;
}

async function run<T>(db: PGlite, user: User, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx: Transaction) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [
      user.id,
      JSON.stringify({ sub: user.id, role: "authenticated", is_anonymous: user.anon }),
    ]);
    await tx.exec("set local role authenticated");
    return (await tx.query(sql, params)).rows as T[];
  });
}

/** Imitação do PostgREST: upsert com "merge-duplicates" e RPC. */
function remoteFor(db: PGlite, user: User, online: () => boolean): Remote {
  const fail = (error: unknown) => ({ ok: false as const, network: false, message: String((error as Error).message) });
  return {
    async upsert(table: Table, rows: Row[]) {
      if (!online()) return { ok: false, network: true, message: "offline" };
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      const list = columns.map((column) => `"${column}"`).join(", ");
      const updates = columns.filter((column) => column !== "id").map((column) => `"${column}" = excluded."${column}"`).join(", ");
      try {
        await run(db, user,
          `insert into public.${table} (${list})
           select ${list} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)
           on conflict (id) do update set ${updates}`,
          [JSON.stringify(rows)]);
        return { ok: true };
      } catch (error) {
        return fail(error);
      }
    },
    async upload(path: string) {
      if (!online()) return { ok: false, network: true, message: "offline" };
      try {
        await run(db, user, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [path]);
        return { ok: true };
      } catch (error) {
        return fail(error);
      }
    },
    async pull(since: string | null) {
      if (!online()) return { ok: false, network: true, message: "offline" };
      try {
        const [row] = await run<{ data: never }>(db, user, "select pull_changes($1) as data", [since]);
        return { ok: true, data: row.data };
      } catch (error) {
        return fail(error);
      }
    },
  };
}

/** Um aparelho: estado local, fila e cursor, como o app guarda. */
class Device {
  state: AppState = { activeId: "", trips: [] };
  queue: Mutation[] = [];
  rejected: Mutation[] = [];
  cursor: string | null = null;
  online = true;
  files = new Map<string, Blob>();
  readonly remote: Remote;
  readonly user: User;

  constructor(db: PGlite, user: User) {
    this.user = user;
    this.remote = remoteFor(db, user, () => this.online);
  }

  apply(result: Result) {
    assert.equal(result.error, undefined, result.error);
    this.commit(result.state!);
  }

  commit(next: AppState) {
    const diff = diffForSync(this.state, next, this.user.id);
    this.state = diff.state;
    this.queue = enqueue(this.queue, diff.mutations);
  }

  async sync() {
    const outcome = await push(this.queue, this.remote, async (id) => this.files.get(id));
    this.queue = outcome.remaining;
    this.rejected.push(...outcome.rejected);
    if (outcome.offline) return false;
    const pulled = await this.remote.pull(outcome.rejected.length ? null : this.cursor);
    if (!pulled.ok) return false;
    const pending = new Set(this.queue.map((item) => item.key));
    this.state = applyPull(this.state, pulled.data, pending).state;
    this.cursor = nextCursor(pulled.data.server_time);
    return true;
  }

  get trip() {
    return this.state.trips.find((trip) => trip.id === this.state.activeId)!;
  }
}

const owner: User = { id: "00000000-0000-4000-8000-0000000000a1", anon: false };
const bruno: User = { id: "00000000-0000-4000-8000-0000000000b2", anon: false };
const clara: User = { id: "00000000-0000-4000-8000-0000000000c3", anon: false };

test("two devices stay in sync, offline edits wait in the queue, and the server enforces roles", async (t) => {
  const db = await server();
  for (const user of [owner, bruno, clara]) {
    await db.query("insert into auth.users (id, is_anonymous) values ($1, $2)", [user.id, user.anon]);
  }
  const ana = new Device(db, owner);
  const brunoPhone = new Device(db, bruno);
  const claraPhone = new Device(db, clara);

  await t.test("the owner shares a trip made offline", async () => {
    ana.apply(createTrip(ana.state, { name: "Serra da Mantiqueira", destination: "", startDate: "", endDate: "" }));
    for (const name of ["Ana Costa", "Bruno Lima", "Clara Martins"]) ana.apply(savePerson(ana.state, name));
    const [anaId, brunoId, claraId] = ana.trip.participants.map((person) => person.id);
    ana.apply(
      saveExpense(ana.state, { description: "Chalé", amount: "900,00", date: "2026-12-20", dateValid: true, category: "lodging", payerId: anaId, participantIds: [anaId, brunoId, claraId] }, 0),
    );
    assert.equal(ana.queue.length, 0, "local trips are not synced");
    const trip = { ...ana.trip, sync: { role: "owner" as const } };
    ana.state = { ...ana.state, trips: ana.state.trips.map((item) => (item.id === trip.id ? trip : item)) };
    ana.queue = enqueue(ana.queue, fullUpload(trip, owner.id));
    assert.ok(await ana.sync());
    assert.equal(ana.queue.length, 0);
    assert.equal(ana.rejected.length, 0, ana.rejected.map((item) => item.error).join("; "));
    assert.equal(ana.trip.sync?.role, "owner");
    assert.equal(ana.trip.expenses.length, 1);
  });

  await t.test("participants join through their personal links", async () => {
    const [, brunoId, claraId] = ana.trip.participants.map((person) => person.id);
    for (const [device, personId] of [[brunoPhone, brunoId], [claraPhone, claraId]] as const) {
      const [{ code }] = await run<{ code: string }>(db, owner, "select participant_link_code($1) as code", [personId]);
      await run(db, device.user, "select * from claim_link($1)", [code]);
      assert.ok(await device.sync());
      device.state = { ...device.state, activeId: ana.trip.id };
      assert.equal(device.trip.sync?.role, "participant");
      assert.equal(device.trip.sync?.myParticipantId, personId);
      assert.equal(device.trip.expenses.length, 1);
    }
  });

  await t.test("an expense added offline waits and arrives when the connection returns", async () => {
    const [anaId, brunoId] = ana.trip.participants.map((person) => person.id);
    brunoPhone.online = false;
    brunoPhone.apply(
      saveExpense(brunoPhone.state, { description: "Combustível", amount: "248,00", date: "2026-12-20", dateValid: true, category: "transport", payerId: brunoId, participantIds: [anaId, brunoId] }, 90000),
    );
    assert.equal(brunoPhone.queue.length, 1);
    assert.equal(brunoPhone.queue[0].row.created_by, bruno.id, "new records carry their author");
    assert.equal(await brunoPhone.sync(), false);
    assert.equal(brunoPhone.queue.length, 1, "nothing is lost while offline");
    brunoPhone.online = true;
    assert.ok(await brunoPhone.sync());
    assert.equal(brunoPhone.queue.length, 0);
    assert.ok(await ana.sync());
    assert.deepEqual(ana.trip.expenses.map((expense) => expense.description).sort(), ["Chalé", "Combustível"]);
  });

  await t.test("a participant cannot edit someone else's expense; the server version comes back", async () => {
    const chalet = brunoPhone.trip.expenses.find((expense) => expense.description === "Chalé")!;
    const edited = { ...chalet, cents: 1 };
    brunoPhone.commit({
      ...brunoPhone.state,
      trips: brunoPhone.state.trips.map((trip) => ({ ...trip, expenses: trip.expenses.map((expense) => (expense.id === chalet.id ? edited : expense)) })),
    });
    assert.ok(await brunoPhone.sync());
    assert.equal(brunoPhone.rejected.length, 1);
    assert.match(brunoPhone.rejected[0].error ?? "", /row-level security|policy/i);
    assert.equal(brunoPhone.trip.expenses.find((expense) => expense.id === chalet.id)!.cents, 90000);
  });

  await t.test("the most recent edit wins even if it reaches the server first", async () => {
    const fuel = () => ana.trip.expenses.find((expense) => expense.description.startsWith("Combust"))!;
    ana.online = false;
    const oldEdit = { ...fuel(), description: "Combustível (Ana)" };
    ana.commit({ ...ana.state, trips: ana.state.trips.map((trip) => ({ ...trip, expenses: trip.expenses.map((expense) => (expense.id === oldEdit.id ? oldEdit : expense)) })) });
    ana.queue = ana.queue.map((item) => ({ ...item, row: { ...item.row, edited_at: new Date(Date.now() - 60_000).toISOString() } }));
    const brunoFuel = brunoPhone.trip.expenses.find((expense) => expense.id === oldEdit.id)!;
    brunoPhone.commit({
      ...brunoPhone.state,
      trips: brunoPhone.state.trips.map((trip) => ({ ...trip, expenses: trip.expenses.map((expense) => (expense.id === brunoFuel.id ? { ...brunoFuel, description: "Combustível (Bruno)" } : expense)) })),
    });
    assert.ok(await brunoPhone.sync());
    ana.online = true;
    assert.ok(await ana.sync());
    assert.ok(await ana.sync());
    assert.equal(fuel().description, "Combustível (Bruno)");
  });

  await t.test("payments with receipts: pending until confirmed, receipts visible to admins and authors", async () => {
    const [anaId, brunoId] = ana.trip.participants.map((person) => person.id);
    const payment: Payment = { id: crypto.randomUUID(), fromId: brunoId, toId: anaId, cents: 17600, date: "2026-12-23", status: "confirmed" };
    const attachmentId = crypto.randomUUID();
    brunoPhone.files.set(attachmentId, new Blob(["fake image"], { type: "image/jpeg" }));
    brunoPhone.commit({
      ...brunoPhone.state,
      trips: brunoPhone.state.trips.map((trip) => ({
        ...trip,
        payments: [...(trip.payments ?? []), payment],
        attachments: [
          ...(trip.attachments ?? []),
          { id: attachmentId, paymentId: payment.id, storagePath: `${trip.id}/${attachmentId}.jpg`, mimeType: "image/jpeg", sizeBytes: 10, pendingUpload: true },
        ],
      })),
    });
    assert.ok(await brunoPhone.sync());
    assert.equal(brunoPhone.rejected.length, 1, "only the earlier rejected edit");
    assert.equal(brunoPhone.trip.payments?.[0].status, "pending");
    assert.ok(await ana.sync());
    assert.equal(ana.trip.attachments?.length, 1, "admins see every receipt");
    assert.ok(await claraPhone.sync());
    assert.equal(claraPhone.trip.attachments?.length ?? 0, 0, "other participants don't");
    await run(db, owner, "select confirm_payment($1)", [payment.id]);
    assert.ok(await brunoPhone.sync());
    const synced = brunoPhone.trip;
    assert.equal(synced.payments?.[0].status, "confirmed");
    const report = summarize(synced.participants, synced.expenses, synced.payments);
    const transfers = minimumTransfers(report.people);
    assert.ok(transfers.every((transfer) => transfer.from !== brunoId || transfer.cents < 17600));
  });

  await t.test("a new link removes the trip from the old device", async () => {
    const brunoId = ana.trip.participants[1].id;
    await run(db, owner, "select rotate_participant_link($1)", [brunoId]);
    assert.ok(await brunoPhone.sync());
    assert.equal(brunoPhone.state.trips.length, 0);
  });

  await db.close();
});
