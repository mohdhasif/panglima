// Proxy only the anonymous demo. Never forward Cloudflare credentials or other cookies.
const backend = "https://panglima-preview-c76e032.vercel.app";
const session = "__Host-pl-demo";
export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
  });
  const fail = (status) =>
    Response.json({ error: "Journal unavailable" }, { status, headers });
  if (
    request.method !== "POST" ||
    request.headers.get("Origin") !== origin ||
    request.headers.get("Sec-Fetch-Site") !== "same-origin" ||
    request.headers.get("Content-Type") !== "application/json"
  )
    return fail(403);
  const length = Number(request.headers.get("Content-Length"));
  if (!length || length > 40000) return fail(413);
  const token = request.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)__Host-pl-demo=([a-f0-9]{64})(?:;|$)/)?.[1];
  try {
    const body = await request.text();
    if (body.length > 40000) return fail(413);
    const result = await fetch(backend + "/api/journal", {
      method: "POST",
      redirect: "manual",
      headers: {
        Origin: backend,
        "Sec-Fetch-Site": "same-origin",
        "Content-Type": "application/json",
        ...(token ? { Cookie: session + "=" + token } : {}),
      },
      body,
    });
    if (result.status >= 300 && result.status < 400) return fail(502);
    if (!result.headers.get("Content-Type")?.startsWith("application/json"))
      return fail(502);
    const fresh = result.headers
      .get("Set-Cookie")
      ?.match(/^__Host-pl-demo=([a-f0-9]{64});/)?.[1];
    if (fresh && result.ok)
      headers.set(
        "Set-Cookie",
        session +
          "=" +
          fresh +
          "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800",
      );
    return new Response(result.body, { status: result.status, headers });
  } catch {
    return fail(502);
  }
}
