import { setup, student, admin, api } from "./demo.mjs";
import assert from "node:assert/strict";
const db = await setup();
const call = (id, op, p) => api(db, id, op, p);
const list = await call(admin, "members");
const a = list.find((x) => x.status === "pending").id;
await assert.rejects(call(student, "members"));
await assert.rejects(call(a, "journal"));
await assert.rejects(call(student, "decide", { id: a, status: "active" }));
await call(admin, "decide", { id: a, status: "active" });
const today = (await call(a, "me")).today;
const rec = {
  key: crypto.randomUUID(),
  day: today,
  lot: 0.11,
  layers: 30,
  capital: 50, balance: 150, pnl: 999,
  side: "Buy",
  symbol: "XAUUSD",
  note: "",
};
await call(a, "save", rec);
await call(a, "save", rec);
const j = await call(a, "journal");
assert.equal(j.net, 100);
assert.equal(j.total, 1);
assert.equal(j.volume, 3.3);
await assert.rejects(
  call(a, "save", {
    key: crypto.randomUUID(),
    day: today,
    symbol: "",
    side: "Rest",
    note: "No setup",
  }),
);
await call(a, "remove", rec);
await call(a, "save", {
  key: crypto.randomUUID(),
  day: today,
  symbol: "",
  side: "Rest",
  note: "No setup",
});
assert.equal((await call(a, "journal")).total, 0);
assert.equal(
  (await db.query("select panglima.gap($1,panglima.today()+1) n", [a])).rows[0].n,
  1,
);
assert.equal((await call(admin, "rules")).rest, false);
await db.query("update panglima.member set since_day='2025-01-03' where id=$1", [
  a,
]);
assert.equal(
  (await db.query("select panglima.gap($1,'2025-01-06') n", [a])).rows[0].n,
  3,
);
await db.exec(
  "select panglima.check_days('2025-01-06');select panglima.check_days('2025-01-06');select panglima.check_days('2025-01-07');select panglima.check_days('2025-01-08')",
);
assert.equal((await call(a, "me")).status, "suspended");
await assert.rejects(call(a, "journal"));
assert.equal(
  (
    await db.query(
      "select * from panglima.mail where member=$1 and event='reminder'",
      [a],
    )
  ).rows.length,
  1,
);
const suspended = await call(a, "me");
assert.equal(suspended.gap, null);
assert.ok(
  (await call(admin, "me")).inactive.some((x) => x.id === a),
  "admin sees inactivity suspension",
);
assert.equal((await call(admin, "me")).reminder, 3);
assert.equal((await call(admin, "me")).blockday, 5);
await call(admin, "decide", { id: a, status: "active" });
const restored = await call(a, "me");
assert.equal(restored.status, "active");
assert.equal(restored.gap, 0);
assert.equal(restored.inactive, null);
console.log(
  "PASS: roles, approval, journal, lot, retry, conflict, weekend, reminders, suspension, reactivation",
);
await db.close();
