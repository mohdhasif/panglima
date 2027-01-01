// Runs schema.sql + contest.sql + library.sql + production.sql against a small stand-in for Supabase Auth.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { deliver } from "./push.mjs";
import { sendEmails } from "./emails.mjs";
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
await db.exec(readFileSync("contest.sql", "utf8"));
await db.exec(readFileSync("library.sql", "utf8"));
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
  broker: "Demo", currency: "USD", source: "Other", referral: "", ...more,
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
const a = await signup("alya", info("alya", { mentor: true, status: "active", extra: "x", kind: "Real" }));
const b = await signup("badrul");
let me = await call(a, "me");
assert.equal(me.status, "verify");
assert.equal(me.mentor, false, "metadata cannot grant mentor access");
assert.equal(me.email, "alya@example.test");
for (const k of ["mentor", "status", "extra", "kind", "referral"]) assert.ok(!(k in me.info), k);
const users = async () => (await db.query("select count(*)::int n from auth.users")).rows[0].n;
await assert.rejects(signup("other", info("ALYA")), /userhandle/, "username is unique");
await assert.rejects(signup("nophone", info("nophone", { phone: "" })));
await assert.rejects(signup("longone", info("longone", { broker: "x".repeat(121) })));
assert.equal(await users(), 3, "a rejected signup leaves no login behind");
// Another system in the same project signs up, confirms and changes its login.
const [other] = await as("supabase_auth_admin", "insert into auth.users(email) values('other@example.test') returning id");
await confirm(other.id);
await assert.rejects(call(other.id, "me"), /Unauthorized/);
await assert.rejects(call(other.id, "members"), /Unauthorized/);
assert.equal((await db.query("select count(*)::int n from panglima.member")).rows[0].n, 3);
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

// Withdrawals are optional, limited to the balance, and never change P&L
for (const withdrawal of ["80.01", "-1", "x", "1.234"])
  await assert.rejects(call(a, "save", { ...t1, balance: "80", withdrawal }), /Invalid trade amounts|invalid input/, withdrawal);
const withdrawn = async (more) => {
  await call(a, "save", { ...t1, time: "09:05", balance: "80", rr: "", ...more });
  const [x] = (await call(a, "journal")).rows;
  return [x.withdrawal, x.pnl];
};
assert.deepEqual(await withdrawn({ withdrawal: "30.50" }), [30.5, -20]);
assert.deepEqual(await withdrawn({}), [30.5, -20], "an app version without the field keeps it");
assert.deepEqual(await withdrawn({ withdrawal: "0" }), [null, -20]);
await call(a, "save", { key: crypto.randomUUID(), day: "2026-01-02", side: "Rest", symbol: "", note: "Holiday", withdrawal: "5" });
const holiday = (await call(a, "journal")).rows.find((x) => x.side === "Rest");
assert.equal(holiday.withdrawal, null);
await call(a, "remove", { key: holiday.id });

// The combined dashboard is for the mentor only; a language belongs to one account
await assert.rejects(call(a, "overall"), /Mentor required/);
const combined = await call(boss, "overall");
assert.deepEqual(combined.members.map((m) => m.id).sort(), [a, b].sort());
assert.deepEqual(combined.rows.map((r) => [r.id, r.owner, r.pnl, r.time]), [[t1.key, a, -20, "09:05"]]);
assert.ok(!JSON.stringify(combined).includes("@"), "no emails or phone numbers are sent");
await call(a, "language", { language: "ms" });
await call(boss, "language", { language: "ms" });
assert.equal((await call(a, "me")).info.language, "ms");
assert.equal((await call(boss, "me")).info.language, "ms");
assert.equal((await call(b, "me")).info.language, undefined);
for (const language of ["fr", "", null]) await assert.rejects(call(a, "language", { language }), /Invalid language/);
await call(a, "profile", { name: "Alya", options: { "Dark Mode": true } });
assert.equal((await call(a, "me")).info.language, "ms", "saving settings keeps the language");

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
const mailbox = [];
const post = (send = async (m) => { mailbox.push(m); }) =>
  sendEmails(worker, send, { from: "x@example.test", adminEmail: "admin@example.test", appUrl: "https://app.test" });
assert.equal(await post(async () => { throw Error("test outage"); }), 0);
assert.equal(await post(), 0, "failed emails wait before a retry");
await db.query("update panglima.mail set due=now()");
await post();
assert.ok(mailbox.some((m) => m.to === "badrul@example.test" && /suspended/.test(m.subject)));
assert.ok(mailbox.some((m) => m.to === "admin@example.test"));
assert.equal(await post(), 0, "sent once");

// Performance alerts, weekly report and the email setting
const queued = async (id, event) =>
  (await db.query("select * from panglima.mail where member=$1 and event=$2 order by id", [id, event])).rows;
await call(boss, "decide", { id: b, status: "active" });
const set = (options) => call(b, "profile", { options });
const lose = (time, more = {}) => call(b, "save", trade({ day, time, capital: "1000", balance: "990", ...more }));
await db.query("delete from panglima.entry where owner=$1", [b]);
await lose("09:00");
await lose("10:00");
assert.equal((await queued(b, "streak")).length, 0, "two losses are not a streak");
await lose("11:00");
await lose("12:00");
assert.equal((await queued(b, "streak")).length, 1, "one alert per streak");
assert.equal((await queued(b, "dayloss")).length, 0, "4% is below the limit");
await lose("13:00");
await lose("14:00");
const [loss, ...rest] = await queued(b, "dayloss");
assert.equal(rest.length, 0);
assert.deepEqual([loss.data.percent, loss.data.net, loss.email], [5, -50, true]);
await lose("15:00", { balance: "1100" });
for (const time of ["16:00", "17:00"]) await lose(time);
assert.equal((await queued(b, "streak")).length, 1, "a win resets the streak");
await set({ "Performance Alerts": false });
await lose("18:00");
assert.equal((await queued(b, "streak")).length, 1, "alerts switched off");
await set({ "Performance Alerts": true, "Email Notifications": false });
await lose("19:00");
const second = (await queued(b, "streak"))[1];
assert.equal(second.email, false, "app only when email is off");
assert.ok((await call(b, "me")).events.some((e) => e.id === Number(second.id)));
await db.query("delete from panglima.mail where event in('streak','dayloss')");
await db.query("delete from panglima.entry where owner=$1", [b]);
for (let i = 0; i < 4; i++) await lose("10:0" + i, { day: "2025-01-0" + (i + 1), balance: "500" });
assert.equal((await queued(b, "streak")).length + (await queued(b, "dayloss")).length, 0, "old entries stay quiet");

// 2025-01-06 is a Monday; the week before is 2024-12-30 to 2025-01-05.
await db.query("delete from panglima.entry where owner=$1", [b]);
await lose("10:00", { day: "2024-12-29" });
await lose("10:00", { day: "2024-12-30", balance: "1100.50" });
await lose("10:00", { day: "2025-01-05" });
await lose("10:00", { day: "2025-01-06" });
const weekly = (at) => db.query("select panglima.weekly($1::timestamp)", [at]);
await weekly("2025-01-06 07:59");
assert.equal((await queued(b, "weekly")).length, 0);
await set({ "Weekly Report": false });
await weekly("2025-01-06 08:00");
assert.equal((await queued(b, "weekly")).length, 0, "report switched off");
await set({ "Weekly Report": true, "Email Notifications": true });
for (const at of ["2025-01-06 08:00", "2025-01-06 09:00", "2025-01-12 23:00"]) await weekly(at);
const reports = await queued(b, "weekly");
assert.equal(reports.length, 1, "one report per week");
const { from, to, trades, wins, losses, net } = reports[0].data;
assert.deepEqual([from, to, trades, wins, losses, net], ["2024-12-30", "2025-01-05", 2, 1, 1, 90.5]);
mailbox.length = 0;
await post();
const report = mailbox.find((m) => /Weekly report/.test(m.subject));
assert.equal(report.to, "badrul@example.test");
assert.match(report.text, /Trades: 2[\s\S]*Win rate: 50%[\s\S]*Net P&L: \+90\.50 USD/);

// Email off: reminders are not emailed, a suspension always is.
await set({ "Email Notifications": false });
await db.query("delete from panglima.entry where owner=$1", [b]);
await db.query("delete from panglima.mail where member=$1", [b]);
for (const age of [3, 5]) {
  await db.query("update panglima.member set since_day=panglima.today()-$2::int where id=$1", [b, age]);
  await worker("select panglima.run_checks()");
}
mailbox.length = 0;
await post();
assert.equal((await queued(b, "reminder")).length, 1);
assert.deepEqual(mailbox.filter((m) => m.to === "badrul@example.test").map((m) => m.subject), ["Panglima | Account suspended"]);
for (const sql of [
  "select * from panglima.entry", "select info from panglima.member", "update panglima.member set status='active'",
  "update panglima.mail set recipient='x'", "select panglima.check_days('2999-01-01')", "select * from auth.users",
])
  await assert.rejects(worker(sql), /permission denied/, sql);

// Contest through the production entry point. Student b has email switched off.
await call(boss, "decide", { id: b, status: "active" });
await lose("10:00", { balance: "1100" });
const contest = (user, p = {}) => call(user, "contest", p);
await assert.rejects(contest(b, { action: "create" }), /Mentor required/);
await contest(boss, { action: "create", title: "Growth", category: "Growth", prize: "Gift", rules: "", picture: "data:image/jpeg;base64," + "A".repeat(5900), starts: day, ends: day, minimum: 1 });
const [open] = (await contest(b)).items;
assert.equal(open.board[0].handle, "badrul");
assert.ok(!JSON.stringify(open).includes(b), "student ids stay private");
assert.equal((await queued(b, "contest_open"))[0].email, false);
assert.equal((await queued(a, "contest_open"))[0].email, true);
// The leaderboard is shared for a short time. An edit recounts it at once.
const shown = async () => (await contest(b)).items[0];
const before = await shown();
assert.deepEqual(Object.keys(before).filter((k) => /cache|board_at|poster_key|picture/.test(k)), []);
assert.ok(before.posterKey);
await db.query("update panglima.contest set board_cache='[]'");
assert.deepEqual((await shown()).board, [], "a fresh leaderboard is reused");
await db.query("update panglima.contest set board_at=now()-interval '1 minute'");
assert.deepEqual((await shown()).board, before.board, "an old leaderboard is recounted");
await db.query("update panglima.contest set board_cache='[]'");
await contest(boss, { action: "edit", id: open.id, title: "Growth", category: "Growth", prize: "Gift", rules: "", keepPoster: true, starts: day, ends: day, minimum: 1 });
assert.deepEqual((await shown()).board, before.board, "an edit recounts");
assert.equal((await shown()).posterKey, before.posterKey);
await db.query("update panglima.contest set board_cache='[]'");
await db.query("update panglima.contest set starts=starts-1,ends=ends-1");
await db.query("update panglima.entry set day=day-1 where owner=$1", [b]);
await contest(boss, { action: "finish", id: open.id });
assert.equal((await queued(b, "contest_won"))[0].email, true, "prizes are always emailed");
mailbox.length = 0;
await post();
assert.ok(mailbox.some((m) => m.to === "badrul@example.test" && /won a contest/.test(m.subject)));
assert.ok(!mailbox.some((m) => m.to === "badrul@example.test" && /New contest/.test(m.subject)));
for (const role of ["anon", "authenticated", "panglima_worker"])
  await assert.rejects(as(role, "select * from panglima.contest", [], a), /permission denied/);

// A library link saved by the mentor reaches every active student.
const zoom = { resource: "zoom", url: "https://zoom.us/j/123" };
await assert.rejects(call(b, "library", zoom), /Invalid update/);
await call(boss, "library", zoom);
for (const id of [a, b]) assert.equal((await call(id, "library")).zoom, zoom.url);

// Email change and account deletion follow the login
await as("supabase_auth_admin", "update auth.users set email='New@example.test' where id=$1", [a]);
assert.equal((await call(a, "me")).email, "new@example.test");
assert.equal((await call(a, "me")).status, "active");
await as("supabase_auth_admin", "delete from auth.users where id=$1", [a]);
await assert.rejects(call(a, "me"), /Unauthorized/);
assert.equal((await db.query("select * from panglima.entry where owner=$1", [a])).rows.length, 0);
console.log("PASS: signup, verification, saved fields, isolation, profile, access, worker role, email settings, alerts, weekly report, contest, library, deletion");
await db.close();
