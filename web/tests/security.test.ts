// Segurança no banco: criptografia de dados pessoais, painel do dono do
// sistema (com segundo fator e registro), limite de tentativas, permissões da
// API e fila de notificações. Roda as migrações num Postgres em WebAssembly.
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
const outsider: User = { id: "00000000-0000-4000-8000-000000000004", anon: false };
const ceo: User = { id: "00000000-0000-4000-8000-000000000009", anon: false };

const TRIP = "10000000-0000-4000-8000-000000000001";
const ANA = "20000000-0000-4000-8000-000000000001";
const BRUNO = "20000000-0000-4000-8000-000000000002";

type Run = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

function as(db: PGlite, user: User, aal: "aal1" | "aal2" = "aal1"): Run {
  return async (sql, params) =>
    db.transaction(async (tx: Transaction) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [
        user.id,
        JSON.stringify({ sub: user.id, role: "authenticated", is_anonymous: user.anon, aal }),
      ]);
      await tx.exec("set local role authenticated");
      const result = await tx.query(sql, params);
      return result.rows as never;
    });
}

async function setup() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(stub);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), "utf8"));
  }
  for (const user of [owner, bruno, outsider, ceo]) {
    await db.query("insert into auth.users (id, email, is_anonymous) values ($1, $2, $3)", [
      user.id,
      user.anon ? null : `${user.id.slice(-1)}@exemplo.com`,
      user.anon,
    ]);
  }
  await db.query("insert into private.platform_admins (user_id) values ($1)", [ceo.id]);
  const asOwner = as(db, owner);
  await asOwner("insert into trips (id, name, created_by) values ($1, 'Chapada', $2)", [TRIP, owner.id]);
  await asOwner(
    "insert into participants (id, trip_id, name, sort_key, pix_key) values ($1, $3, 'Ana', 1, 'ana@pix.com'), ($2, $3, 'Bruno', 2, '')",
    [ANA, BRUNO, TRIP],
  );
  const [{ code }] = await asOwner<{ code: string }>("select participant_link_code($1) as code", [BRUNO]);
  await as(db, bruno)("select * from claim_link($1)", [code]);
  return db;
}

test("security", async (t) => {
  const db = await setup();
  const asOwner = as(db, owner);
  const asBruno = as(db, bruno);
  const asOutsider = as(db, outsider);
  const asCeo = as(db, ceo, "aal2");
  const asCeoNoMfa = as(db, ceo, "aal1");

  await t.test("Pix key and phone are stored encrypted and shown only to members", async () => {
    await asBruno("update participants set pix_key = '11999998888', phone = '(18) 99999-1234' where id = $1", [BRUNO]);
    const raw = await db.query<{ pix_key: string | null; phone: string | null; pix_key_enc: Uint8Array; phone_enc: Uint8Array }>(
      "select pix_key, phone, pix_key_enc, phone_enc from participants where id = $1",
      [BRUNO],
    );
    assert.equal(raw.rows[0].pix_key, null, "plain text is never kept");
    assert.equal(raw.rows[0].phone, null);
    assert.ok(raw.rows[0].pix_key_enc && raw.rows[0].phone_enc);
    assert.ok(!Buffer.from(raw.rows[0].pix_key_enc).toString("latin1").includes("11999998888"));

    const [{ pull_changes: view }] = await asOwner<{ pull_changes: { participants: { id: string; pix_key: string; phone: string }[] } }>(
      "select pull_changes(null)",
    );
    const brunoRow = view.participants.find((row) => row.id === BRUNO)!;
    assert.equal(brunoRow.pix_key, "11999998888");
    assert.equal(brunoRow.phone, "(18) 99999-1234");
    assert.equal(view.participants.find((row) => row.id === ANA)!.pix_key, "ana@pix.com", "keys saved before are encrypted too");
    assert.ok(!("pix_key_enc" in brunoRow), "ciphertext is not sent to the app");

    const [{ pull_changes: outside }] = await asOutsider<{ pull_changes: { participants: unknown[] } }>("select pull_changes(null)");
    assert.equal(outside.participants.length, 0);
    const [{ secret }] = await asOutsider<{ secret: string | null }>("select private.reveal($1, $2::bytea) as secret", [
      TRIP,
      raw.rows[0].pix_key_enc,
    ]);
    assert.equal(secret, null, "a non-member cannot decrypt");
  });

  await t.test("null keeps the key, an empty string removes it", async () => {
    await asOwner("update participants set name = 'Bruno Lima', edited_at = now() + interval '1 second' where id = $1", [BRUNO]);
    const kept = await asOwner<{ k: string }>("select private.reveal(trip_id, pix_key_enc) as k from participants where id = $1", [BRUNO]);
    assert.equal(kept[0].k, "11999998888");
    await asBruno("update participants set pix_key = '', edited_at = now() + interval '2 seconds' where id = $1", [BRUNO]);
    const gone = await asOwner<{ k: string | null }>("select private.reveal(trip_id, pix_key_enc) as k from participants where id = $1", [BRUNO]);
    assert.equal(gone[0].k, null);
  });

  await t.test("the platform admin needs the second factor", async () => {
    await assert.rejects(asCeoNoMfa("select admin_overview()"), /segundo fator/);
    await assert.rejects(as(db, owner, "aal2")("select admin_overview()"), /segundo fator/);
    const [{ admin_overview: overview }] = await asCeo<{ admin_overview: { users: number; trips: number; daily: unknown[] } }>(
      "select admin_overview()",
    );
    assert.equal(Number(overview.trips), 1);
    assert.equal(overview.daily.length, 30);
    const [{ admin_whoami: who }] = await asCeoNoMfa<{ admin_whoami: { is_admin: boolean; aal: string } }>("select admin_whoami()");
    assert.deepEqual(who, { is_admin: true, aal: "aal1" });
  });

  await t.test("support views are logged", async () => {
    const [{ admin_trip: trip }] = await asCeo<{ admin_trip: { participants: { pix_key: string }[]; members: unknown[] } }>(
      "select admin_trip($1)",
      [TRIP],
    );
    assert.equal(trip.participants.length, 2);
    assert.equal(trip.members.length, 2);
    const users = await asCeo<{ email: string }>("select * from admin_list_users(null, true)");
    assert.equal(users.length, 4);
    await asCeo("select admin_participant_link($1, false)", [ANA]);
    const log = await asCeo<{ action: string; admin_email: string }>("select * from admin_audit_log(10)");
    assert.deepEqual(
      log.map((row) => row.action),
      ["participant.link_viewed", "trip.view"],
    );
    assert.equal(log[0].admin_email, "9@exemplo.com");
    await assert.rejects(asOwner("select * from admin_audit_log(10)"));
    await assert.rejects(asCeo("select admin_record('apagar tudo')"), /inválida/);
  });

  await t.test("deleting an account keeps trips that have another admin", async () => {
    const [{ admin_prepare_user_deletion: deleted }] = await asCeo<{ admin_prepare_user_deletion: string[] }>(
      "select admin_prepare_user_deletion($1)",
      [owner.id],
    );
    assert.deepEqual(deleted, [TRIP], "a trip with no other admin goes away with its owner");
    await db.query("delete from auth.users where id = $1", [owner.id]);
    assert.equal((await db.query("select * from trips")).rows.length, 0);
    await assert.rejects(asCeo("select admin_prepare_user_deletion($1)", [ceo.id]), /dono do sistema/);
  });

  await t.test("too many link attempts are blocked", async () => {
    const asTry = as(db, outsider);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      assert.equal((await asTry("select * from claim_link('p.00000000-0000-4000-8000-000000000000.xxxx')")).length, 0);
    }
    await assert.rejects(asTry("select * from claim_link('p.00000000-0000-4000-8000-000000000000.xxxx')"), /Muitas tentativas/);
  });

  await t.test("nothing in the API runs for anonymous visitors", async () => {
    const open = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')`,
    );
    assert.deepEqual(open.rows.map((row) => row.proname), []);
    const tables = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public', 'private') and c.relkind = 'r' and has_table_privilege('anon', c.oid, 'select')`,
    );
    assert.deepEqual(tables.rows.map((row) => row.relname), []);
    const noRls = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity`,
    );
    assert.deepEqual(noRls.rows.map((row) => row.relname), [], "every table has row level security");
  });
});

test("push notifications are queued for the right people", async () => {
  const db = await setup();
  const asOwner = as(db, owner);
  const asBruno = as(db, bruno);
  await asOwner("select set_my_participant($1, $2)", [TRIP, ANA]);
  await asBruno("select save_push_subscription('https://push.example.com/bruno', 'p256', 'auth')");
  await asOwner("select save_push_subscription('https://push.example.com/ana', 'p256', 'auth')");
  await assert.rejects(asBruno("insert into push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://x.com', $1, 'a', 'b')", [owner.id]));

  // Ana (dono) lança uma despesa com Bruno: só Bruno recebe.
  await asOwner(
    `insert into expenses (trip_id, description, cents, category, date, payer_id, participant_ids, created_by)
     values ($1, 'Pousada', 50000, 'lodging', '2027-01-12', $2, array[$2, $3]::uuid[], $4)`,
    [TRIP, ANA, BRUNO, owner.id],
  );
  // Bruno registra que pagou Ana: Ana recebe para confirmar.
  const [payment] = await asBruno<{ id: string }>(
    `insert into payments (trip_id, from_id, to_id, cents, date, status, created_by)
     values ($1, $2, $3, 25000, '2027-01-20', 'confirmed', $4) returning id`,
    [TRIP, BRUNO, ANA, bruno.id],
  );
  // Ana confirma: Bruno recebe o aviso.
  await asOwner("select confirm_payment($1)", [payment.id]);

  const queue = await db.query<{ kind: string; user_ids: string[]; payload: Record<string, unknown> }>(
    "select kind, user_ids, payload from private.push_queue order by id",
  );
  assert.deepEqual(
    queue.rows.map((row) => [row.kind, row.user_ids]),
    [
      ["expense", [bruno.id]],
      ["payment_pending", [owner.id]],
      ["payment_confirmed", [bruno.id]],
    ],
  );
  assert.equal(queue.rows[1].payload.actor, "Bruno");
  const calls = await db.query<{ url: string }>("select url from net.calls");
  assert.ok(calls.rows.every((row) => row.url.endsWith("/functions/v1/notificar")));

  const [{ push_take: none }] = (await db.query<{ push_take: unknown[] }>("select push_take('errado')").catch(() => ({ rows: [{ push_take: null }] }))).rows;
  assert.equal(none, null, "the queue only opens with the secret");
  const secret = (await db.query<{ value: string }>("select value from private.settings where key = 'push_secret'")).rows[0].value;
  const taken = (await db.query<{ push_take: { kind: string; subscriptions: unknown[] }[] }>("select push_take($1)", [secret])).rows[0].push_take;
  assert.equal(taken.length, 3);
  assert.equal(taken[0].subscriptions.length, 1);
  const again = (await db.query<{ push_take: unknown[] }>("select push_take($1)", [secret])).rows[0].push_take;
  assert.equal(again.length, 0, "each notice goes out once");
});
