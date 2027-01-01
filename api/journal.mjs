// Anonymous demo only. Never accepts a production account ID or database key.
import { createHash, randomBytes } from "node:crypto";
const allowed = new Set([
  "me",
  "journal",
  "save",
  "remove",
  "profile",
  "signup",
  "verify",
  "rules",
  "members",
  "decide",
  "contest", "library", "inbox",
  "language", "overall",
]);
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (
    req.method !== "POST" ||
    req.headers["content-type"] !== "application/json" ||
    req.headers.origin !== "https://" + req.headers.host ||
    req.headers["sec-fetch-site"] !== "same-origin"
  )
    return res.status(403).json({ error: "same origin required" });
  const key = process.env.PANGLIMA_BRIDGE_KEY?.trim();
  if (!key) return res.status(503).json({ error: "service unavailable" });
  const { id, op, p = {} } = req.body || {};
  if (
    !allowed.has(op) ||
    typeof id !== "string" ||
    id.length > 64 ||
    !p ||
    typeof p !== "object" ||
    Array.isArray(p) ||
    JSON.stringify(p).length > 9000
  )
    return res.status(400).json({ error: "invalid request" });
  const token = req.cookies?.["__Host-pl-demo"];
  if (!token && !["me", "signup"].includes(op))
    return res.status(401).json({ error: "expired" });
  const fresh = !token || !/^[a-f0-9]{64}$/.test(token);
  const nonce = fresh ? randomBytes(32).toString("hex") : token;
  const sid = createHash("sha256").update(nonce).digest("hex");
  try {
    const upstream = await fetch(
      "https://avckysyinlnefzdhnfpg.supabase.co/functions/v1/panglima-demo-bridge",
      {
        method: "POST",
        // Run next to the database in Sydney, like this function (see vercel.json).
        headers: {
          "Content-Type": "application/json",
          "x-panglima-key": key,
          "x-region": "ap-southeast-2",
        },
        body: JSON.stringify({ sid, op, actor: id, p }),
        signal: AbortSignal.timeout(15000),
      },
    );
    const result = await upstream.json();
    if (!upstream.ok) {
      console.warn("demo request failed", upstream.status, op);
      return res
        .status(upstream.status === 400 ? 400 : 503)
        .json({
          error: ["No Trade", "duplicate"].includes(result?.error)
            ? result.error
            : "Could not reach the journal",
        });
    }
    if (fresh)
      res.setHeader(
        "Set-Cookie",
        "__Host-pl-demo=" +
          nonce +
          "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800",
      );
    return res.status(200).json(result);
  } catch {
    return res.status(503).json({ error: "service unavailable" });
  }
}
