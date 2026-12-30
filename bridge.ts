import postgres from "npm:postgres@3.4.7";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  max: 1,
  prepare: false,
  idle_timeout: 10,
  connect_timeout: 6,
});
Deno.serve(async (req) => {
  const result = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const secret = req.headers.get("x-panglima-key") || "";
    const digest = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)),
      ),
    )
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("");
    if (req.method !== "POST" || digest !== "BRIDGE_HASH")
      return result({ error: "denied" }, 403);
    const body = await req.text();
    if (body.length > 12500) return result({ error: "too large" }, 413);
    const { sid, op, actor, p } = JSON.parse(body);
    if (!/^[a-f0-9]{64}$/.test(sid) || typeof op !== "string" || !p)
      return result({ error: "invalid" }, 400);
    const [row] =
      await sql`select panglima.demo_request(${sid}::text,${op}::text,${actor || ""}::text,${JSON.stringify(p)}::text::jsonb) as payload`;
    return result(row.payload);
  } catch (e) {
    const code = e?.code || "connection";
    console.error("Pang Lima error", code);
    return result(
      {
        error:
          code === "23505"
            ? "duplicate"
            : e?.message === "No Trade"
              ? "No Trade"
              : code === "P0001"
                ? "invalid request"
                : "service unavailable",
      },
      ["23505", "P0001", "23514", "22P02", "22003"].includes(code) ? 400 : 503,
    );
  }
});
