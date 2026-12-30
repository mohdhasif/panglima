import { setup, student, admin, api } from "./demo.mjs";
import { deliver } from "./push.mjs";
import assert from "node:assert/strict";
const db = await setup();
const query = (s, p) => db.query(s, p);
const url = (n) => "https://fcm.googleapis.com/fcm/send/" + n;
const sub = (n) => ({ endpoint: url(n), keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) } });
const count = async () => (await query("select count(*)::int n from panglima.push")).rows[0].n;
await api(db, student, "subscribe", sub("student"));
await api(db, student, "subscribe", sub("student"));
await api(db, admin, "subscribe", sub("admin"));
assert.equal(await count(), 2);
for (const endpoint of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com@evil.test/x"])
  await assert.rejects(api(db, student, "subscribe", { ...sub("x"), endpoint }));
await assert.rejects(api(db, student, "subscribe", { endpoint: url("x"), keys: {} }));
await api(db, student, "unsubscribe", { endpoint: url("admin") });
assert.equal(await count(), 2, "cannot remove another member's device");

await query("delete from panglima.mail");
await query("delete from panglima.entry where owner=$1", [student]);
const age = (n) => query("update panglima.member set since_day=panglima.today()-$2::int where id=$1", [student, n]);
let out = [];
const send = async (d, body) => out.push([d.endpoint.split("/").pop(), JSON.parse(body)]);
await age(2);
await query("select panglima.check_days()");
assert.equal(await deliver(query, send), 0);
await age(3);
await query("select panglima.check_days()");
assert.equal(await deliver(query, async () => { throw { statusCode: 503 }; }), 0);
assert.equal(await deliver(query, send), 1, "temporary failure is retried");
assert.equal(out[0][0], "student");
assert.match(out[0][1].title, /Inactive for 3 days/);
await query("select panglima.check_days()");
assert.equal(await deliver(query, send), 0, "sent once");
assert.equal((await api(db, student, "me")).events[0].event, "reminder");

out = [];
await age(5);
await query("select panglima.check_days()");
assert.equal(await deliver(query, send), 2);
assert.deepEqual(out.map((x) => x[0]).sort(), ["admin", "student"]);
assert.equal((await api(db, admin, "me")).events[0].event, "suspended");
await assert.rejects(api(db, student, "subscribe", sub("late")));

await query("update panglima.mail set pushed=null");
await deliver(query, async () => { throw { statusCode: 410 }; });
assert.equal(await count(), 0, "expired devices are removed");
console.log("PASS: push subscriptions, day 3, day 5, admin, retry, expiry");
await db.close();
