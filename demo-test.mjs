import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const d = new PGlite();
try {
  await d.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  await d.exec(fs.readFileSync("schema.sql", "utf8"));
  await d.exec(fs.readFileSync("demo-db.sql", "utf8"));await d.exec(fs.readFileSync("demo-cohort.sql","utf8"));
  await d.exec(fs.readFileSync("demo-capital.sql","utf8"));
  const upgrade = fs.readFileSync("migrations/2027-01-02-withdrawal.sql", "utf8");
  await d.exec(upgrade);
  await d.exec(upgrade);
  const combined = fs.readFileSync("migrations/2027-01-03-overall-language.sql", "utf8");
  await d.exec(combined);
  await d.exec(combined);
  const a = "a".repeat(64),
    b = "b".repeat(64),
    user = "11111111-1111-4111-8111-111111111111",
    admin = "22222222-2222-4222-8222-222222222222";
  const call = async (op, p = {}, actor = user, sid = a) =>
    (
      await d.query("select panglima.demo_request($1,$2,$3,$4) payload", [
        sid,
        op,
        actor,
        p,
      ])
    ).rows[0].payload;
  for (const sid of [a, b]) await call("me", {}, user, sid);
  assert.equal((await call("journal")).rows.length, 96);
  // The combined dashboard is for the mentor and stays inside one workspace.
  await assert.rejects(call("overall"));
  const all = await call("overall", {}, admin);
  assert.equal(all.members.length, 6);
  assert.equal(all.rows.filter((r) => r.owner === user).length, 96);
  let each = 0;
  for (const m of all.members) each += (await call("journal", { id: m.id }, admin)).rows.length;
  assert.equal(all.rows.length, each, "every student's rows, once");
  await call("language", { language: "ms" });
  assert.equal((await call("me")).info.language, "ms");
  assert.equal((await call("me", {}, admin)).info.language, undefined, "each account has its own");
  assert.equal((await call("me", {}, user, b)).info.language, undefined);
  await assert.rejects(call("language", { language: "fr" }));
  const first = (await call("journal")).rows[0];
  for (const [capital,balance] of [[0,1],[50,-1],[null,30],[20,1.234]]) {
    await assert.rejects(call("save",{...first,key:first.id,capital,balance}));
  }
  await call("save", { ...first, key: first.id, capital:50, balance:120, pnl:999 });
  const edited=(await call("journal",{id:user},admin)).rows[0];
  assert.equal(edited.capital,50);
  assert.equal(edited.balance,120);
  assert.equal((await call("journal")).rows[0].pnl, 70);
  assert.equal((await call("journal", {}, user, b)).rows[0].pnl, 5.7);
  for (const withdrawal of ["120.01", "-1", "x", "1.234"])
    await assert.rejects(call("save", { ...first, key: first.id, capital: 50, balance: 120, withdrawal }));
  await call("save", { ...first, key: first.id, capital: 50, balance: 120, withdrawal: "30.50" });
  let paid = (await call("journal")).rows.find((x) => x.id === first.id);
  assert.deepEqual([paid.withdrawal, paid.pnl], [30.5, 70], "a withdrawal is not a loss");
  await call("save", { ...first, key: first.id, capital: 50, balance: 120, withdrawal: "" });
  paid = (await call("journal")).rows.find((x) => x.id === first.id);
  assert.equal(paid.withdrawal, null);
  await call("remove", { key: first.id });
  assert.equal((await call("journal")).rows.length, 95);
  await call("save", {
    day: "2026-07-31",
    key: "new",
    symbol: "XAUUSD",
    capital: 42, balance: 0,
    lot: 1,
    layers: 2,
    side: "Buy",
    time: "12:00",
    entry: 1,
    exit: 2,
    rr: 3,
    note: "test",
  });
  assert.equal((await call("journal")).rows[0].rr, 3);
  assert.equal((await call("journal")).rows[0].pnl,-42);
  const id = await call("signup", {
    email: "user@example.test",
    info: { name: "Student", username: "student" },
  });
  await call("verify", {}, id);
  await assert.rejects(call("journal", {}, id));
  await call("decide", { id, status: "active" }, admin);
  await call(
    "profile",
    { name: "Student Two", options: { theme: "dark" } },
    id,
  );
  assert.equal((await call("me", {}, id)).info.name, "Student Two");
  assert.equal((await call("members", {}, admin)).length, 8);
  assert.equal((await call("journal", { id: user }, id)).rows.length, 0);
  assert.equal((await call("inbox", {}, admin)).length, 2);
  await assert.rejects(call("members", {}, user));
  console.log(
    "PASS: demo data, edits, deletion, workspace isolation, settings, members and events",
  );
} catch (e) {
  console.error(e.message, e.where, e.position);
  process.exitCode = 1;
} finally {
  await d.close();
}
