import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(
    "create role anon; create role authenticated; create role service_role;",
  );
  for (const file of [
    "schema",
    "contest",
    "demo-db",
    "demo-cohort",
    "demo-capital",
    "demo-contest",
    "library",
  ])
    await db.exec(readFileSync(file + ".sql", "utf8"));
  const student = "11111111-1111-4111-8111-111111111111",
    admin = "22222222-2222-4222-8222-222222222222";
  const call = async (id, p = {}, ws = "a", op = "library") =>
    (
      await db.query("select panglima.demo_request($1,$2,$3,$4) as x", [
        ws.repeat(64),
        op,
        id,
        p,
      ])
    ).rows[0].x;
  for (const ws of ["a", "b"]) await call(student, {}, ws, "me");
  const url = "https://example.org/book";
  for (const resource of ["ebook", "telegram", "video"]) {
    await assert.rejects(call(student, { resource, url }));
    await call(admin, { resource, url });
    await call(admin, { resource, url: url + "2" });
    assert.equal((await call(student))[resource], url + "2");
    await assert.rejects(call(student, { resource, url: "" }));
    await call(admin, { resource, url: "" });
    assert.equal((await call(student))[resource], undefined);
  }
  const resource = "zoom";
  for (const v of [
    "javascript:alert(1)",
    "http://example.org",
    "https://u:p@example.org/",
  ])
    await assert.rejects(call(admin, { resource, url: v }));
  await call(admin, { resource, url });
  await call(admin, { resource, url: url + "2" });
  assert.equal((await call(student)).zoom, url + "2");
  assert.deepEqual(await call(student, {}, "b"), {});
  await call(admin, { resource, url: "" });
  assert.equal((await call(student)).zoom, undefined);
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  for (const id of [a, b])
    await db.query(
      "insert into panglima.member(id,email,info,mentor,status) values($1,$2,$3,$4,'active')",
      [
        id,
        id + "@example.test",
        {
          username: id === a ? "mentor" : "student",
          name: "Example",
          phone: "0123456789",
          state: "KL",
          broker: "Demo",
          source: "Other",
          kind: "Demo",
          currency: "USD",
        },
        id === a,
      ],
    );
  const prod = async (id, p = {}) =>
    (await db.query("select panglima.api($1,'library',$2) as x", [id, p]))
      .rows[0].x;
  assert.deepEqual(await prod(b), {});
  await assert.rejects(prod(b, { resource, url }));
  await prod(a, { resource, url });
  assert.equal((await prod(b)).zoom, url);
  console.log(
    "PASS Library permissions, editable links, URL validation and isolation",
  );
} catch (e) {
  console.error(e.message, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
