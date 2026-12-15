// Testa as migrações do Supabase (papéis, links e regras de acesso) num
// Postgres em WebAssembly (PGlite), sem precisar de um projeto de verdade.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const migrationsDir = new URL("../../supabase/migrations/", import.meta.url);
const stub = readFileSync(new URL("./support/supabase-stub.sql", import.meta.url), "utf8");

interface User {
  id: string;
  anon: boolean;
}

const owner: User = { id: "00000000-0000-4000-8000-000000000001", anon: false };
const bruno: User = { id: "00000000-0000-4000-8000-000000000002", anon: false };
const clara: User = { id: "00000000-0000-4000-8000-000000000003", anon: false };
const outsider: User = { id: "00000000-0000-4000-8000-000000000004", anon: false };
const coadmin: User = { id: "00000000-0000-4000-8000-000000000005", anon: false };
/** Sessão anônima (sem conta): não pode mais entrar em nada. */
const ghost: User = { id: "00000000-0000-4000-8000-000000000006", anon: true };

const TRIP = "10000000-0000-4000-8000-000000000001";
const ANA = "20000000-0000-4000-8000-000000000001";
const BRUNO = "20000000-0000-4000-8000-000000000002";
const CLARA = "20000000-0000-4000-8000-000000000003";
const FUND = "20000000-0000-4000-8000-000000000009";

async function setup() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(stub);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), "utf8"));
  }
  for (const user of [owner, bruno, clara, outsider, coadmin, ghost]) {
    await db.query("insert into auth.users (id, email, is_anonymous) values ($1, $2, $3)", [
      user.id,
      user.anon ? null : `${user.id.slice(-1)}@exemplo.com`,
      user.anon,
    ]);
  }
  return db;
}

type Run = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

function as(db: PGlite, user: User): Run {
  return async (sql, params) =>
    db.transaction(async (tx: Transaction) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [
        user.id,
        JSON.stringify({ sub: user.id, role: "authenticated", is_anonymous: user.anon }),
      ]);
      await tx.exec("set local role authenticated");
      const result = await tx.query(sql, params);
      return result.rows as never;
    });
}

test("roles, personal links and row level security", async (t) => {
  const db = await setup();
  const asOwner = as(db, owner);
  const asBruno = as(db, bruno);
  const asClara = as(db, clara);
  const asOutsider = as(db, outsider);
  const asCoadmin = as(db, coadmin);
  const asGhost = as(db, ghost);

  await t.test("a permanent account creates a trip and becomes its owner", async () => {
    await asOwner("insert into trips (id, name, created_by) values ($1, 'Florianópolis', $2)", [TRIP, owner.id]);
    const members = await asOwner<{ role: string }>("select role from trip_members where trip_id = $1", [TRIP]);
    assert.deepEqual(members.map((row) => row.role), ["owner"]);
    await asOwner(
      `insert into participants (id, trip_id, name, color, sort_key, kind) values
       ($1, $5, 'Ana Costa', 0, 1, 'person'), ($2, $5, 'Bruno Lima', 1, 2, 'person'),
       ($3, $5, 'Clara Martins', 2, 3, 'person'), ($4, $5, 'Caixinha', 5, 4, 'fund')`,
      [ANA, BRUNO, CLARA, FUND, TRIP],
    );
    await asOwner(
      `insert into expenses (id, trip_id, description, cents, category, date, payer_id, participant_ids, created_by)
       values (gen_random_uuid(), $1, 'Pousada', 72000, 'lodging', '2026-11-17', $2, array[$2, $3, $4]::uuid[], $5)`,
      [TRIP, ANA, BRUNO, CLARA, owner.id],
    );
  });

  await t.test("anonymous sessions cannot create trips and outsiders see nothing", async () => {
    await assert.rejects(asGhost("insert into trips (name, created_by) values ('X', $1)", [ghost.id]));
    assert.equal((await asOutsider("select * from trips")).length, 0);
    assert.equal((await asOutsider("select * from expenses")).length, 0);
    await assert.rejects(
      asOutsider(
        `insert into expenses (trip_id, description, cents, category, date, payer_id, participant_ids, created_by)
         values ($1, 'Invasão', 100, 'other', '2026-11-17', $2, array[$2]::uuid[], $3)`,
        [TRIP, ANA, outsider.id],
      ),
    );
    await assert.rejects(asOutsider("select participant_link_code($1)", [BRUNO]));
  });

  let brunoCode = "";
  await t.test("the personal link lets a signed-in friend in as that participant", async () => {
    [{ code: brunoCode }] = await asOwner<{ code: string }>("select participant_link_code($1) as code", [BRUNO]);
    assert.match(brunoCode, /^p\.[0-9a-f-]{36}\.[A-Za-z0-9_-]{32}$/);
    await assert.rejects(asGhost("select * from claim_link($1)", [brunoCode]), /Crie uma conta/, "no account, no trip");
    assert.equal((await asBruno("select * from claim_link($1)", [brunoCode.slice(0, -1) + "x"])).length, 0, "a wrong link opens nothing");
    const [claim] = await asBruno<{ role: string; participant_id: string }>("select * from claim_link($1)", [brunoCode]);
    assert.equal(claim.role, "participant");
    assert.equal(claim.participant_id, BRUNO);
    assert.equal((await asBruno("select * from expenses")).length, 1);
    assert.equal((await asBruno("select * from participants")).length, 4);
    const [clara0] = await asOwner<{ code: string }>("select participant_link_code($1) as code", [CLARA]);
    await asClara("select * from claim_link($1)", [clara0.code]);
  });

  await t.test("participants add expenses, edit only their own and change only their Pix key", async () => {
    const created = await asBruno<{ id: string }>(
      `insert into expenses (trip_id, description, cents, category, date, payer_id, participant_ids, created_by)
       values ($1, 'Combustível', 24800, 'transport', '2026-11-16', $2, array[$2, $3]::uuid[], $4) returning id`,
      [TRIP, BRUNO, ANA, bruno.id],
    );
    const own = created[0].id;
    await asBruno("update expenses set cents = 25000, edited_at = now() + interval '1 second' where id = $1", [own]);
    const others = await asBruno("update expenses set cents = 1 where description = 'Pousada' returning id");
    assert.equal(others.length, 0, "RLS hides other people's expenses from updates");
    await asBruno("update participants set pix_key = 'bruno@pix.com' where id = $1", [BRUNO]);
    await assert.rejects(asBruno("update participants set name = 'Bruninho' where id = $1", [BRUNO]));
    await assert.rejects(asBruno("insert into participants (trip_id, name) values ($1, 'Novo')", [TRIP]));
    const pousada = await asOwner<{ cents: string }>("select cents from expenses where description = 'Pousada'");
    assert.equal(Number(pousada[0].cents), 72000);
  });

  await t.test("splits must be coherent and stay inside the trip", async () => {
    const insert = (values: string, mode: string) =>
      asOwner(
        `insert into expenses (trip_id, description, cents, category, date, payer_id, participant_ids, split_mode, split_values, created_by)
         values ($1, 'Teste', 1000, 'food', '2026-11-16', $2, array[$2, $3]::uuid[], '${mode}', ${values}, $4)`,
        [TRIP, ANA, BRUNO, owner.id],
      );
    await insert("array[600, 400]::bigint[]", "amounts");
    await insert("array[7000, 3000]::bigint[]", "percent");
    await insert("array[2, 1]::bigint[]", "weights");
    await assert.rejects(insert("array[600, 300]::bigint[]", "amounts"));
    await assert.rejects(insert("array[5000, 4000]::bigint[]", "percent"));
    await assert.rejects(insert("null", "weights"));
    await assert.rejects(
      asOwner(
        `insert into expenses (trip_id, description, cents, category, date, payer_id, participant_ids, created_by)
         values ($1, 'Fora', 100, 'other', '2026-11-16', $2, array[$2, $2]::uuid[], $3)`,
        [TRIP, ANA, owner.id],
      ),
    );
  });

  await t.test("the most recent edit wins, even when an older one arrives later", async () => {
    await asOwner("update expenses set description = 'Pousada na Lagoa', edited_at = now() + interval '2 minutes' where description = 'Pousada'");
    await asOwner("update expenses set description = 'Edição antiga', edited_at = now() - interval '1 hour' where description = 'Pousada na Lagoa'");
    const rows = await asOwner<{ description: string }>("select description from expenses where cents = 72000");
    assert.equal(rows[0].description, "Pousada na Lagoa");
  });

  await t.test("payments: the payer's record waits for the receiver or an admin", async () => {
    const [payment] = await asBruno<{ id: string; status: string }>(
      `insert into payments (trip_id, from_id, to_id, cents, date, status, created_by)
       values ($1, $2, $3, 3861, '2026-11-18', 'confirmed', $4) returning id, status`,
      [TRIP, BRUNO, ANA, bruno.id],
    );
    assert.equal(payment.status, "pending");
    await assert.rejects(asBruno("select confirm_payment($1)", [payment.id]));
    await assert.rejects(
      asBruno(
        `insert into payments (trip_id, from_id, to_id, cents, date, created_by)
         values ($1, $2, $3, 100, '2026-11-18', $4)`,
        [TRIP, CLARA, ANA, bruno.id],
      ),
      "cannot register payments between other people",
    );
    await asOwner("select confirm_payment($1)", [payment.id]);
    const [confirmed] = await asBruno<{ status: string; confirmed_by: string }>("select status, confirmed_by from payments where id = $1", [payment.id]);
    assert.equal(confirmed.status, "confirmed");
    assert.equal(confirmed.confirmed_by, owner.id);
    await asBruno("update payments set cents = 3900, edited_at = now() + interval '3 seconds' where id = $1", [payment.id]);
    const [edited] = await asBruno<{ status: string }>("select status from payments where id = $1", [payment.id]);
    assert.equal(edited.status, "pending", "changing a confirmed amount needs a new confirmation");
  });

  await t.test("receipts: admins see all, each participant sees their own", async () => {
    const [expense] = await asBruno<{ id: string }>("select id from expenses where created_by = $1", [bruno.id]);
    await asBruno(
      `insert into attachments (trip_id, expense_id, storage_path, mime_type, size_bytes, created_by)
       values ($1, $2, $4, 'image/jpeg', 2048, $3)`,
      [TRIP, expense.id, bruno.id, `${TRIP}/nota.jpg`],
    );
    await asBruno("insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${TRIP}/nota.jpg`]);
    assert.equal((await asOwner("select * from attachments")).length, 1);
    assert.equal((await asOwner("select * from storage.objects")).length, 1);
    assert.equal((await asClara("select * from attachments")).length, 0);
    assert.equal((await asClara("select * from storage.objects")).length, 0);
    await assert.rejects(asOutsider("insert into storage.objects (bucket_id, name) values ('receipts', $1)", [`${TRIP}/x.jpg`]));
  });

  await t.test("admin invites need a permanent account", async () => {
    const [{ code }] = await asOwner<{ code: string }>("select admin_invite_code($1) as code", [TRIP]);
    await assert.rejects(asGhost("select * from claim_link($1)", [code]));
    const [claim] = await asCoadmin<{ role: string }>("select * from claim_link($1)", [code]);
    assert.equal(claim.role, "admin");
    await asCoadmin("insert into participants (trip_id, name, sort_key) values ($1, 'Diego Rocha', 5)", [TRIP]);
    await assert.rejects(asCoadmin("select set_member_role($1, $2, 'participant')", [TRIP, owner.id]));
    const members = await asOwner<{ email: string | null }>("select * from list_members($1)", [TRIP]);
    assert.equal(members.length, 4);
    assert.ok(members.some((member) => member.email));
    const asParticipant = await asBruno<{ email: string | null }>("select * from list_members($1)", [TRIP]);
    assert.ok(asParticipant.every((member) => member.email === null), "participants don't see e-mails");
  });

  await t.test("pull_changes returns only what each user may see", async () => {
    const [{ pull_changes: everything }] = await asOwner<{ pull_changes: Record<string, unknown[]> }>("select pull_changes(null)");
    assert.equal(everything.trips.length, 1);
    assert.equal(everything.participants.length, 5);
    assert.equal(everything.attachments.length, 1);
    const [{ pull_changes: brunoView }] = await asBruno<{ pull_changes: Record<string, unknown[]> }>("select pull_changes(null)");
    assert.equal(brunoView.attachments.length, 1);
    const [{ pull_changes: claraView }] = await asClara<{ pull_changes: Record<string, unknown[]> }>("select pull_changes(null)");
    assert.equal(claraView.attachments.length, 0);
    assert.equal(claraView.expenses.length, everything.expenses.length);
    const [{ pull_changes: later }] = await asOwner<{ pull_changes: Record<string, unknown[]> }>(
      "select pull_changes(now() + interval '1 hour')",
    );
    assert.equal(later.expenses.length, 0);
  });

  await t.test("a new link revokes the old one and the devices that used it", async () => {
    await asOwner("select rotate_participant_link($1)", [BRUNO]);
    assert.equal((await asBruno("select * from trips")).length, 0);
    assert.equal((await asBruno("select * from claim_link($1)", [brunoCode])).length, 0);
  });

  await t.test("an anonymous session sees nothing, even with an old membership", async () => {
    await db.query("insert into trip_members (trip_id, user_id, role, participant_id) values ($1, $2, 'participant', $3)", [TRIP, ghost.id, CLARA]);
    assert.equal((await asGhost("select * from trips")).length, 0);
    assert.equal((await asGhost("select * from expenses")).length, 0);
    assert.equal((await asGhost("select * from participants")).length, 0);
    const [{ pull_changes: view }] = await asGhost<{ pull_changes: Record<string, unknown[]> }>("select pull_changes(null)");
    assert.equal(view.memberships.length, 0);
    assert.equal(view.trips.length, 0);
    await assert.rejects(asGhost("select consume_ai_quota()"));
    await assert.rejects(asGhost("select save_push_subscription('https://push.example/x', 'k', 'a')"));
    await db.query("delete from trip_members where user_id = $1", [ghost.id]);
  });

  await t.test("the activity log records who did what", async () => {
    const actions = await asOwner<{ action: string }>("select action from activity order by id");
    const list = actions.map((row) => row.action);
    for (const action of ["trip.created", "participant.created", "expense.created", "expense.updated", "payment.created", "payment.confirmed", "attachment.created"]) {
      assert.ok(list.includes(action), action);
    }
    assert.ok(!list.includes("participant.updated") || list.filter((action) => action === "participant.updated").length === 1);
  });

  await db.close();
});
