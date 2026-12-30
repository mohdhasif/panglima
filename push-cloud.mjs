import { buildPushPayload } from "@block65/webcrypto-web-push";
import { messages } from "./push.mjs";
const apikey = "sb_publishable_1ZEDsQGY4WWk_9HLaMQPnA_znRENxG_";
export async function run(env, request = fetch) {
  if (!env.TOKEN || !env.PRIVATE || !env.PUBLIC)
    throw Error("Push configuration missing");
  async function rpc(results) {
    const res = await request(
      "https://avckysyinlnefzdhnfpg.supabase.co/rest/v1/rpc/pang_push_tick",
      {
        method: "POST",
        headers: { apikey, "Content-Type": "application/json" },
        body: JSON.stringify({ credential: env.TOKEN, results }),
        redirect: "manual",
      },
    );
    if (!res.ok) throw Error("Push queue " + res.status);
    return res.json();
  }
  const jobs = await rpc(null);
  if (!jobs.length) return;
  const results = await Promise.all(
    jobs.map(async (job) => {
      const { id, endpoint, keys, demo, event, rules, data } = job;
      const text =
        event === "test"
          ? ["Test notification", "Notifications are enabled on this device."]
          : event === "admin_suspended"
            ? [
                "Student suspended",
                "A student was blocked for inactivity. Open the app to review.",
              ]
            : messages(event, rules || {}, data);
      if (!text) return { id, status: 204 };
      try {
        const url = new URL(endpoint);
        if (
          url.protocol !== "https:" ||
          url.port ||
          url.username ||
          url.password ||
          !/^(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/.test(
            url.hostname,
          )
        )
          return { id, status: 410 };
        const payload = await buildPushPayload(
          {
            data: JSON.stringify({
              title: (demo ? "Demo · " : "") + text[0],
              body: text[1],
              tag: "pl-cloud-" + id,
            }),
            options: { ttl: 3600 },
          },
          { endpoint, keys, expirationTime: null },
          {
            subject: "https://panglima-app.pages.dev/",
            publicKey: env.PUBLIC,
            privateKey: env.PRIVATE,
          },
        );
        const result = await request(endpoint, {
          ...payload,
          redirect: "manual",
          signal: AbortSignal.timeout(10000),
        });
        return { id, status: result.status };
      } catch {
        return { id, status: 503 };
      }
    }),
  );
  await rpc(results);
  console.log(
    "Push status",
    results.map((r) => r.status),
  );
}
export default {
  async scheduled(_event, env) {
    await run(env);
  },
};
