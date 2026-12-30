// Use only the hashed session cookie created by the anonymous journal.
export async function onRequestPost({ request }) {
  const token = request.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)__Host-pl-demo=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (
    !token ||
    request.headers.get("Origin") !== new URL(request.url).origin ||
    request.headers.get("Sec-Fetch-Site") !== "same-origin" ||
    request.headers.get("Content-Type") !== "application/json" ||
    Number(request.headers.get("Content-Length")) > 4000
  )
    return new Response(null, { status: 403 });
  const workspace = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  const { op, id, p } = await request.json();
  const result = await fetch(
    "https://avckysyinlnefzdhnfpg.supabase.co/rest/v1/rpc/pang_push_device",
    {
      method: "POST",
      headers: {
        apikey: "sb_publishable_1ZEDsQGY4WWk_9HLaMQPnA_znRENxG_",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: op, device: p, actor: id, workspace }),
      redirect: "manual",
    },
  );
  if (!result.ok)
    return Response.json({ error: "Push unavailable" }, { status: 400 });
  return Response.json(await result.json(), {
    headers: { "Cache-Control": "no-store" },
  });
}
