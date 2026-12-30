import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  for (const name of [
    "schema",
    "contest",
    "demo-db",
    "demo-cohort",
    "demo-capital",
    "demo-contest",
  ])
    await db.exec(readFileSync(name + ".sql", "utf8"));
  const admin = "22222222-2222-4222-8222-222222222222",
    student = "11111111-1111-4111-8111-111111111111";
  async function call(actor, p = {}, op = "contest", ws = "a") {
    return (
      await db.query("select panglima.demo_request($1,$2,$3,$4) as x", [
        ws.repeat(64),
        op,
        actor,
        p,
      ])
    ).rows[0].x;
  }
  await call(student, {}, "me");
  await db.exec(
    "create or replace function panglima.today() returns date language sql stable as $$ select date '2026-12-30' $$",
  );
  const form = {
    action: "create",
    title: "July Challenge",
    starts: "2026-07-01",
    ends: "2026-07-31",
    minimum: 5,
    category: "Total lots",
    rules: "",
    prize: "Medal",
  };
  await assert.rejects(call(student, form));
  const [c] = (await call(admin, form)).items;
  assert.equal(c.board[0].trades, 48);
  assert.equal(c.board[0].score, 9.6);
  assert.equal(c.board[0].person, undefined);
  await call(student, {}, "me", "b");
  assert.equal((await call(student, {}, "contest", "b")).items.length, 0);
  const id = c.id;
  const edit = { ...form, id, action: "edit" };
  for (const [category, score] of [
    ["Consistency", null],
    ["Win rate", 68.75],
    ["Growth", undefined],
    ["Lucky draw", 1],
  ]) {
    const item = (await call(admin, { ...edit, category })).items[0];
    if (score === null) assert.ok(item.board[0].score > 1);
    else assert.equal(item.board[0]?.score, score);
  }
  await assert.rejects(call(student, { action: "finish", id }));

  const win = (await call(admin, { action: "finish", id })).items[0].winner;
  assert.ok(win.handle);
  await assert.rejects(call(admin, { action: "finish", id }));
  assert.deepEqual((await call(student)).items[0].winner, win);
  // Old single-winner results still open after the upgrade.
  await db.query(
    "update panglima.contest set prizes=null,result=result-'winners' where id=$1",
    [id],
  );
  const legacy = (await call(student)).items[0];
  assert.deepEqual(legacy.prizes, ["Medal"]);
  assert.deepEqual(legacy.winners, [win]);
  await db.query(
    "update panglima.demo_person set status='active' where sid=$1 and not mentor",
    ["a".repeat(64)],
  );
  // Use fixed dates so all seven sample students qualify regardless of today's date.
  await db.query(
    `insert into panglima.demo_trade(sid,id,owner,day,side,symbol,lot,layers,pnl,note)
     select sid,'fixture-'||id,id,'2026-12-28','Buy','XAUUSD',0.01,1,1,'Fixture'
     from panglima.demo_person where sid=$1 and not mentor`,
    ["a".repeat(64)],
  );
  const prizes = ["Bike", "Phone", "Tablet", "Cash", "Voucher"];
  const multi = {
    ...form,
    minimum: 1,
    starts: "2026-01-01",
    ends: "2026-12-29",
    prizes,
  };
  await assert.rejects(call(admin, { ...multi, prizes: [" "] }));
  const token = crypto.randomUUID();
  const picture = "data:image/jpeg;base64," + "A".repeat(9400);
  for (const offset of [0, 8000]) {
    const part = {
      action: "upload",
      token,
      offset,
      chunk: picture.slice(offset, offset + 8000),
    };
    await assert.rejects(call(student, part));
    await call(admin, part);
  }
  const item = (
    await call(admin, { ...multi, upload: token, bytes: picture.length })
  ).items[0];
  assert.equal(
    (await call(student, { action: "poster", id: item.id })).picture,
    picture,
  );
  assert.equal(
    await call(student, { action: "poster", id: item.id }, "contest", "b"),
    null,
  );
  const finished = (
    await call(admin, { action: "finish", id: item.id })
  ).items.find((x) => x.id === item.id);
  assert.ok(finished.board.length >= 5);
  assert.equal(finished.winners.length, 5);
  assert.deepEqual(finished.winners, finished.board.slice(0, 5));
  assert.deepEqual(finished.prizes, prizes);
  const draw = (await call(admin, { ...multi, category: "Lucky draw" }))
    .items[0];
  const locked = (
    await call(admin, { action: "finish", id: draw.id })
  ).items.find((x) => x.id === draw.id);
  assert.equal(
    new Set(locked.winners.map((x) => x.handle)).size,
    Math.min(5, draw.board.length),
  );
  assert.ok(locked.winners.every((x) => !x.person));
  await assert.rejects(call(admin, { action: "finish", id: draw.id }));
  // Production uses a separate project without demo workspace foreign keys.
  await db.exec(
    "alter table panglima.contest drop constraint contest_workspace",
  );
  const u = crypto.randomUUID(),
    m = crypto.randomUUID();
  for (const uid of [u, m])
    await db.query(
      "insert into panglima.member(id,email,info,mentor,status) values($1,$2,$3,$4,'active')",
      [
        uid,
        uid + "@example.test",
        {
          username: uid === u ? "student" : "teacher",
          name: "Demo",
          phone: "0123456789",
          state: "KL",
          broker: "Test",
          currency: "USD",
          source: "Test",
          kind: "Demo",
        },
        uid === m,
      ],
    );
  async function prod(actor, p) {
    return (
      await db.query("select panglima.api($1,'contest',$2) as x", [actor, p])
    ).rows[0].x;
  }
  await assert.rejects(prod(u, form));
  await db.query(
    "insert into panglima.entry(id,owner,day,side,symbol,lot,layers,capital,balance,pnl) values(gen_random_uuid(),$1,panglima.today()-1,'Buy','XAUUSD',0.1,2,50,200,150)",
    [u],
  );
  const { day } = (await db.query("select (panglima.today()-1)::text as day"))
    .rows[0];
  const prodContest = (
    await prod(m, {
      ...form,
      starts: day,
      ends: day,
      minimum: 1,
      category: "Growth",
    })
  ).items[0];
  assert.equal(prodContest.board[0].score, 300);
  await prod(m, { action: "finish", id: prodContest.id });
  assert.equal(
    (
      await db.query(
        "select event from panglima.mail where event like 'contest_%'",
      )
    ).rows.length,
    2,
  );
  console.log(
    "PASS contest permissions, eligibility, ranking, isolation, frozen winner and notifications",
  );
} catch (e) {
  console.error(e.message, e.where, e.stack?.slice(0, 260));
  process.exitCode = 1;
} finally {
  await db.close();
}
