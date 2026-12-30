import { run } from "./push-cloud.mjs";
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
console.log("PASS mock transport and payloads");
