import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 820 } });
  p.setDefaultTimeout(60000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const target = process.env.PREVIEW_URL || "http://127.0.0.1:5182";
  const calls = [];
  p.on("request", (r) => {
    if (["fetch", "xhr"].includes(r.resourceType())) calls.push(r.url());
  });
  await p.goto(target, { waitUntil: "domcontentloaded" });
  console.log("loaded");
  await p.waitForSelector(".graph");
  await p.screenshot({ path: "desktop.png", fullPage: true });
  await btn("Rekod trade");
  await p.fill("[name=symbol]", "EURUSD");
  await p.fill("[name=pnl]", "20");
  await btn("Sahkan");
  await p.waitForSelector("text=+20.00");
  await btn("Edit");
  await btn("Padam");
  await btn("Sahkan");
  await p.waitForSelector(".overlay", { state: "detached" });
  await p.reload();
  await p.waitForSelector(".graph");
  await btn("Daftar");
  const user = "uji" + Date.now();
  for (const [k, v] of Object.entries({
    name: user,
    username: user,
    email: user + "@example.test",
    phone: "0123456789",
    capital: "100",
    broker: "Test",
  }))
    await p.fill("[name=" + k + "]", v);
  await p.check("[type=checkbox]");
  await btn("Hantar permohonan");
  await btn("Simulasi sahkan e-mel");
  await p.getByText("Menunggu kelulusan", { exact: true }).waitFor();
  await btn("Admin");
  const row = p.locator("article").filter({ hasText: user });
  await row.getByText("Luluskan").click();
  await btn("Sahkan");
  await row.getByText("Aktif", { exact: true }).waitFor();
  await p.locator(".demo").getByText("Pelajar", { exact: true }).click();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForSelector(".graph");
  await p.screenshot({ path: "mobile.png", fullPage: true });
  console.log(
    "PASS registration, verify, approval, add, remove. Mobile width:",
    await p.evaluate(() => document.documentElement.scrollWidth),
  );
  if (process.env.PREVIEW_URL && calls.length)
    throw Error("Unexpected data request: " + calls.join(","));
} finally {
  await b.close();
}
