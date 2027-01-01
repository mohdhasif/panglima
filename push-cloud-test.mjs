import cloud, { run, startEmails } from "./push-cloud.mjs";
import * as webpush from "web-push";
import assert from "node:assert/strict";
import { randomBytes, createECDH } from "node:crypto";
const k = webpush.generateVAPIDKeys();
const testkeys = {
  p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
  auth: randomBytes(16).toString("base64url"),
};
const jobs = [
  "test",
  "reminder",
  "warning",
  "suspended",
  "admin_suspended",
].map((event, id) => ({
  event,
  id,
  demo: id === 0,
  endpoint: "https://fcm.googleapis.com/fcm/send/test",
  rules: { reminder: 3, warning: 4, blockday: 5 },
  keys: testkeys,
}));
let verified = false;
await run(
  { TOKEN: "fixture", PRIVATE: k.privateKey, PUBLIC: k.publicKey },
  async (url, opts) => {
    if (url.includes("supabase.co")) {
      const { results } = JSON.parse(opts.body);
      if (!results) return Response.json(jobs);
      assert.deepEqual(
        results.map((r) => r.status),
        jobs.map(() => 201),
      );
      verified = true;
    } else {
      assert.ok(opts.body);
      assert.equal(opts.redirect, "manual");
      assert.ok(
        new Headers(opts.headers).get("authorization")?.startsWith("vapid "),
      );
      return new Response(null, { status: 201 });
    }
    return Response.json([]);
  },
);
assert.ok(verified);

// The email workflow starts every ten minutes, and only with a GitHub token.
const at = (minute) => Date.UTC(2027, 0, 2, 3, minute);
let calls = 0;
const github = (status) => async (url, opts) => {
  calls++;
  assert.equal(
    url,
    "https://api.github.com/repos/mohdhasif/panglima/actions/workflows/worker.yml/dispatches",
  );
  assert.equal(opts.headers.Authorization, "Bearer gh");
  assert.deepEqual(JSON.parse(opts.body), { ref: "main" });
  return new Response(null, { status });
};
const env = { GITHUB_TOKEN: "gh" };
assert.equal(await startEmails({}, at(10), github(204)), false);
assert.equal(await startEmails(env, at(11), github(204)), false);
assert.equal(calls, 0);
let starts = 0;
for (let m = 0; m < 60; m++) starts += await startEmails(env, at(m), github(204));
assert.equal(starts, 6);
await assert.rejects(startEmails(env, at(0), github(401)), /Email workflow 401/);
// An expired GitHub token is reported, but push notifications still go out.
const real = globalThis.fetch;
let ticks = 0;
globalThis.fetch = async (url) => {
  if (String(url).includes("supabase.co")) {
    ticks++;
    return Response.json([]);
  }
  return new Response(null, { status: 401 });
};
await assert.rejects(
  cloud.scheduled(
    { scheduledTime: at(20) },
    { TOKEN: "fixture", PRIVATE: k.privateKey, PUBLIC: k.publicKey, GITHUB_TOKEN: "gh" },
  ),
  /Scheduled work failed/,
);
globalThis.fetch = real;
assert.equal(ticks, 1);
console.log("PASS mock transport and payloads");
