import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 820 } });
  p.setDefaultTimeout(30000);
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
  for (const k of ["48", "68.8%", "+1,248.50 USD", "350.00 USD", "-320.75 USD"])
    await p
      .locator(".pl-metrics")
      .getByText(k, { exact: true })
      .first()
      .waitFor();
  if ((await p.locator("html").getAttribute("lang")) !== "en")
    throw Error("English required");
  await btn("Weekly");
  await btn("Daily");
  await btn("Monthly");
  await btn("Analytics");
  await p.getByText("Performance Overview", { exact: true }).waitFor();
  await p.screenshot({ path: "analytics.png", fullPage: true });
  for (const item of ["Risk Analysis", "Trading Patterns", "Profit Factor"])
    await btn(item);
  await btn("Reports");
  await p.getByText(/Best day: .*246.50/).waitFor();
  const pending = p.waitForEvent("download");
  await btn("Download PDF");
  const file = await pending;
  console.log("PDF:", file.suggestedFilename(), await file.failure());
  await p.screenshot({ path: "reports.png", fullPage: true });
  await btn("Settings");
  await p.screenshot({ path: "settings.png", fullPage: true });
  await btn("Appearance");
  await btn("Dark Mode");
  await btn("Dark Mode");
  await btn("Save Changes");
  await btn("Trade Journal");
  await p.screenshot({ path: "journal.png", fullPage: true });
  await btn("Losses");
  await btn("All Trades");
  await btn("Add trade");
  await p.fill("[name=symbol]", "EURUSD");
  await p.fill("[name=capital]", "50");
  await p.fill("[name=balance]", "200");
  await p.fill("[name=layers]", "30");
  const summary = await p.locator(".trade-summary").innerText();
  for (const value of ["0.30", "+150.00", "+300.00%", "Win"])
    if (!summary.includes(value)) throw Error(summary);
  await p.fill("[name=balance]", "70");
  await p.fill("[name=layers]", "4");
  const verifyLots = async () => {
    const headers = await p.locator("thead th").allTextContents();
    const row = p.locator("tbody tr").filter({ hasText: "+20.00" }).first();
    // The closing form also shows the amount, so wait for the table row itself.
    await row.waitFor();
    const cells = await row.locator("td").allTextContents();
    for (const [column, value] of Object.entries({
      "Lot Size": "0.01",
      Layers: "4",
      "Total Lot Size": "0.04",
    })) {
      if (cells[headers.indexOf(column)] !== value)
        throw Error(column + " mismatch");
    }
  };
  await btn("Confirm");
  await p.waitForSelector("text=+20.00");
  await verifyLots();
  await p.reload();
  await p.waitForSelector(".graph");
  await btn("Trade Journal");
  await p.waitForSelector("text=+20.00");
  await verifyLots();
  await btn("Edit");
  if (
    (await p.inputValue("[name=capital]")) !== "50" ||
    (await p.inputValue("[name=balance]")) !== "70"
  )
    throw Error("Trade amounts lost");
  await btn("Remove");
  await btn("Confirm");
  await p.waitForSelector(".overlay", { state: "detached" });
  await p.locator(".pl-metrics, .pl-pager").first().waitFor();
  await p.reload();
  await p.waitForSelector(".graph");
  await btn("Sign up");
  if (await p.locator("[name=capital]").count())
    throw Error("Capital on signup");
  const user = "test" + Date.now();
  for (const [k, v] of Object.entries({
    name: user,
    username: user,
    email: user + "@example.test",
    phone: "0123456789",
  }))
    await p.fill("[name=" + k + "]", v);
  await p.check("[type=checkbox]");
  await btn("Submit application");
  await btn("Simulate email verification");
  await p.getByText("Awaiting approval", { exact: true }).waitFor();
  await btn("Admin");
  await btn("Students");
  const row = p.locator("article").filter({ hasText: user });
  await row.getByText("Approve").click();
  await btn("Confirm");
  await row.getByText("Active", { exact: true }).waitFor();
  await p.locator(".demo").getByText("Student", { exact: true }).click();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForSelector(".graph");
  await p.screenshot({ path: "mobile.png", fullPage: false });
  for (const tab of [
    "Analytics",
    "Reports",
    "Trade Journal",
    "Settings",
    "Dashboard",
  ]) {
    await p.locator(".pl-dock").getByText(tab, { exact: true }).click();
    if (
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    )
      throw Error("Overflow: " + tab);
  }
  console.log(
    "PASS registration, verify, approval, add, remove. Mobile width:",
    await p.evaluate(() => document.documentElement.scrollWidth),
  );
  if (
    process.env.PREVIEW_URL &&
    calls.some((url) => !url.endsWith("/api/journal"))
  )
    throw Error("Unexpected data request: " + calls.join(","));
} finally {
  await b.close();
}
