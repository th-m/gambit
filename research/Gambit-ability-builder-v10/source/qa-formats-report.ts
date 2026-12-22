// Offline browser regression for the rendered report.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url);
const { chromium } = req(process.env.PLAYWRIGHT_PATH || "playwright");
const path = process.argv.includes("--smoke")
  ? resolve(process.env.TMPDIR || "/tmp", "gambit-formats-smoke")
  : resolve(import.meta.dir, "../formats-study");
const setups = JSON.parse(readFileSync(path + "/setups.json", "utf8"));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  offline: true,
  viewport: { width: 1290, height: 920 },
  acceptDownloads: true,
});
const issues: string[] = [];
page.on("pageerror", (e: Error) => issues.push(e.message));
page.on("request", (r: any) => {
  if (/^https?:/.test(r.url())) issues.push(r.url());
});
page.setDefaultTimeout(5500);
try {
  await page.goto(pathToFileURL(path + "/index.html").href);
  assert.equal(await page.locator("#presets button").count(), 5);
  assert.equal(await page.locator("#groups .record").count(), 7);
  assert.equal(await page.locator("#shifts tr").count(), 5);
  await page.click("#sensitivity summary");
  await page.locator("#shifts button").first().click();
  const previous = await page.locator("#detailTitle").innerText();
  await page.getByRole("button", { name: /^View .* on Evil$/ }).click();
  assert.equal(previous, await page.locator("#detailTitle").innerText());
  assert((await page.locator("#cap").innerText()).toLowerCase().includes("evil"));
  await page.keyboard.press("Escape");
  const fits = async () =>
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      "Page overflow",
    );
  for (const width of [1290, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => scrollTo(0, 0));
    await fits();
    await page.screenshot({ path: "/tmp/g10-report-" + width + ".png" });
    for (const m of ["mission", "election", "hunt", "hearing", "marshal"]) {
      await page.click('#presets [data-mode="' + m + '"]');
      assert.equal(await page.locator("#rows tr").count(), 100);
      await fits();
      await page.click("#openPreset");
      await page.getByRole("button", { name: "Close", exact: true }).click();
    }
    await page.selectOption("#side", "reverse");
    await page.fill("#search", "charmer");
    assert.equal(await page.locator("#rows tr").count(), 1);
    await page.locator("#rows button").first().click();
    assert.equal(await page.locator("#detailTitle").innerText(), "Charmer");
    assert(
      await page.evaluate(() => {
        const d = document.getElementById("detail");
        return d && d.scrollWidth <= d.clientWidth + 1;
      }),
      "Dialog overflow",
    );
    if (width === 390) await page.screenshot({ path: "/tmp/g10-report-charmer.png" });
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#getSetup")]);
    const received = JSON.parse(readFileSync(await download.path(), "utf8"));
    assert.deepEqual(
      received.config,
      setups.find((s: any) => s.mode === "marshal" && s.id === "charmer" && s.kind === "reverse").config,
    );
    assert.equal(received.n, 8);
    await page.keyboard.press("Escape");
    await page.fill("#search", "");
    await page.selectOption("#side", "role");
    await page.locator("#groups button").nth(0).click();
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(issues, []);
  console.log(
    "Passed standalone report, 500 primary role rows, filters, all preset details, importable setup, interaction details and 320–1290px layouts.",
  );
} finally {
  await browser.close();
}
