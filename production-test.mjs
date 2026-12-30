// Runs schema.sql + production.sql against a small stand-in for Supabase Auth.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { deliver } from "./push.mjs";
const db = new PGlite();
await db.exec(`
create role anon;create role authenticated;create role service_role;create role supabase_auth_admin;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(),email text unique,raw_user_meta_data jsonb,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
grant usage on schema auth,public to anon,authenticated,service_role,supabase_auth_admin;
grant all on auth.users to supabase_auth_admin;
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
await db.exec(readFileSync("schema.sql", "utf8"));
await db.exec(readFileSync("production.sql", "utf8"));

// Runs one statement as a database role, with an optional signed-in user.
const as = (role, sql, params = [], user = "") =>
  db.transaction(async (t) => {
    await t.query("select set_config('request.jwt.claims',$1,true)", [
      user && JSON.stringify({ sub: user, role }),
    ]);
    await t.exec("set local role " + role);
    return (await t.query(sql, params)).rows;
  });
const call = async (user, op, p = {}) =>
  (await as("authenticated", "select public.pang_api($1,$2) d", [op, p], user))[0].d;
const info = (username, more = {}) => ({
  name: "Test " + username, username, phone: "0123456789", state: "Selangor",
  broker: "Demo", currency: "USD", source: "Other", kind: "Demo", referral: "", ...more,
});
const signup = async (username, student = info(username)) =>
  (await as("supabase_auth_admin",
    "insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id",
    [username + "@Example.test", { student }]))[0].id;
const confirm = (id) =>
  as("supabase_auth_admin", "update auth.users set email_confirmed_at=now() where id=$1", [id]);
const trade = (more = {}) => ({
  key: crypto.randomUUID(), day: "", symbol: "xauusd", side: "Buy", time: "14:35",
  capital: "100", balance: "150.50", rr: "1.75", lot: "0.1", layers: "2", note: "", ...more,
});

// Signup and email confirmation
const boss = await signup("boss");
const a = await signup("alya", info("alya", { mentor: true, status: "active", extra: "x" }));
const b = await signup("badrul");
let me = await call(a, "me");
assert.equal(me.status, "verify");
assert.equal(me.mentor, false, "metadata cannot grant mentor access");
assert.equal(me.email, "alya@example.test");
for (const k of ["mentor", "status", "extra", "referral"]) assert.ok(!(k in me.info), k);
const users = async () => (await db.query("select count(*)::int n from auth.users")).rows[0].n;
await assert.rejects(signup("other", info("ALYA")), /userhandle/, "username is unique");
await assert.rejects(signup("nophone", info("nophone", { phone: "" })));
await assert.rejects(signup("longone", info("longone", { broker: "x".repeat(121) })));
await assert.rejects(as("supabase_auth_admin", "insert into auth.users(email) values('x@example.test')"), /Student details/);
assert.equal(await users(), 3, "a rejected signup leaves no login behind");
await assert.rejects(db.query("select panglima.make_mentor('boss@example.test')"), /No confirmed/);
for (const id of [boss, a, b]) await confirm(id);
assert.equal((await call(a, "me")).status, "pending");
await assert.rejects(call(a, "save", trade()), /No access/);
await db.query("select panglima.make_mentor(' Boss@example.test ')");
await assert.rejects(call(a, "decide", { id: a, status: "active" }), /No access/);
for (const id of [a, b]) await call(boss, "decide", { id, status: "active" });

// Every submitted field survives a save and an edit
const day = (await call(a, "me")).today;
const t1 = trade({ day });
await call(a, "save", t1);
let [row] = (await call(a, "journal")).rows;
assert.deepEqual(
  [row.time, row.capital, row.balance, row.rr, row.lot, row.layers, row.pnl, row.symbol, row.owner],
  ["14:35", 100, 150.5, 1.75, 0.1, 2, 50.5, "XAUUSD", a],
);
await call(a, "save", { ...t1, time: "09:05", balance: "80", rr: "" });
[row] = (await call(a, "journal")).rows;
assert.deepEqual([row.time, row.balance, row.rr, row.pnl], ["09:05", 80, null, -20]);
for (const bad of [{ rr: "NaN" }, { rr: "-1" }, { capital: "0" }, { time: "99:00" }, { day: "2999-01-01" }])
  await assert.rejects(call(a, "save", trade({ day, ...bad })), JSON.stringify(bad));

// One student cannot reach another student's data
await assert.rejects(call(b, "save", { ...t1, balance: "999" }), /Not saved/);
await call(b, "remove", { key: t1.key });
assert.equal((await call(b, "journal", { id: a, owner: a, actor_id: a })).rows.length, 0);
[row] = (await call(a, "journal")).rows;
assert.equal(row.balance, 80);
for (const op of ["members", "rules", "decide"])
  await assert.rejects(call(b, op, { id: a, status: "suspended", reason: "x" }), /Unknown action/);
assert.equal((await call(boss, "journal", { id: a })).rows.length, 1);
await assert.rejects(call(boss, "save", trade({ day, id: a })), /Unknown action/);

// Profile
await call(a, "profile", { name: "Alya Baru", broker: "New", account: "123", mentor: true, username: "boss2", options: { "Dark Mode": false, evil: true, "Weekly Report": "x" } });
me = await call(a, "me");
assert.deepEqual([me.info.name, me.info.broker, me.info.account, me.info.username, me.mentor], ["Alya Baru", "New", "123", "alya", false]);
assert.deepEqual(me.info.options, { "Dark Mode": false });
await assert.rejects(call(a, "profile", { name: "A" }));
assert.equal((await call(boss, "rules", { reminder: 3, warning: 4, blockday: 5, weekdays: false, rest: false })).blockday, 5);

// No way in except pang_api with a session
await assert.rejects(call("", "me"), /Unauthorized/);
await assert.rejects(call(crypto.randomUUID(), "me"), /Unauthorized/);
await assert.rejects(call(a, "me", []), /Invalid request/);
await assert.rejects(call(a, "me", { x: "x".repeat(10001) }), /Invalid request/);
for (const role of ["anon", "service_role"])
  await assert.rejects(as(role, "select public.pang_api('me')", [], a), /permission denied/);
for (const sql of [
  "select * from panglima.member", "select * from panglima.entry",
  "select panglima.api('" + boss + "','me')", "select panglima.make_mentor('alya@example.test')", "select panglima.run_checks()",
])
  for (const role of ["anon", "authenticated"]) await assert.rejects(as(role, sql, [], a), /permission denied/);

// Worker role: day 5 suspension, push and the email queue
const worker = (sql, p) => as("panglima_worker", sql, p).then((rows) => ({ rows }));
await call(b, "subscribe", { endpoint: "https://fcm.googleapis.com/fcm/send/b", keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) } });
await db.query("update panglima.member set since_day=panglima.today()-5 where id=$1", [b]);
await worker("select panglima.run_checks()");
assert.equal((await call(b, "me")).status, "suspended");
await assert.rejects(call(b, "journal"), /No access/, "suspended with a valid session");
assert.ok((await call(boss, "me")).inactive.some((x) => x.id === b));
let pushed = 0;
await deliver(worker, async () => { pushed++; });
assert.ok(pushed > 0);
await db.query("update panglima.mail set pushed=null");
await deliver(worker, async () => { throw { statusCode: 410 }; });
assert.equal((await db.query("select * from panglima.push")).rows.length, 0);
// The statements worker.mjs uses for email.
const { rows: [claimed] } = await worker("update panglima.mail set due=now()+interval '10 minutes' where id=(select id from panglima.mail where sent is null and attempt<4 and due<=now() order by id limit 1 for update skip locked) returning *");
assert.ok(claimed.recipient);
await worker("update panglima.mail set attempt=attempt+1,due=now()+make_interval(mins=>$2) where id=$1", [claimed.id, 1]);
await worker("update panglima.mail set sent=now() where id=$1", [claimed.id]);
assert.ok((await db.query("select sent from panglima.mail where id=$1", [claimed.id])).rows[0].sent);
for (const sql of [
  "select * from panglima.entry", "select info from panglima.member", "update panglima.member set status='active'",
  "update panglima.mail set recipient='x'", "select panglima.check_days('2999-01-01')", "select * from auth.users",
])
  await assert.rejects(worker(sql), /permission denied/, sql);

// Email change and account deletion follow the login
await as("supabase_auth_admin", "update auth.users set email='New@example.test' where id=$1", [a]);
assert.equal((await call(a, "me")).email, "new@example.test");
assert.equal((await call(a, "me")).status, "active");
await as("supabase_auth_admin", "delete from auth.users where id=$1", [a]);
await assert.rejects(call(a, "me"), /Unauthorized/);
assert.equal((await db.query("select * from panglima.entry where owner=$1", [a])).rows.length, 0);
console.log("PASS: signup, verification, saved fields, isolation, profile, access, worker role, deletion");
await db.close();
