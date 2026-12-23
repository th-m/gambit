import { test, expect, type Browser, type Page, type Route } from "@playwright/test";
import { ports } from "./ports";
import { nominating, openTen, startTen, steer, watch } from "./ten";
import type { Timers, View } from "../preview/game";

// The hosted preview can refuse requests while a full table answers at once.
const { origin, apiOrigin } = ports(4417);
const endpoint = apiOrigin + "/command";
const refuse = (route: Route) => route.fulfill({
  status: 503, headers: { "access-control-allow-origin": "*" }, json: { message: "Service Unavailable" },
});

async function seatBrowser(browser: Browser, id: string, code: string) {
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 360, height: 800 } });
  await context.addInitScript(id => localStorage.setItem("gambit-test-seat", id), id);
  const page = await context.newPage();
  await page.goto("/game/" + code);
  return page;
}

/** Seat 4 plays in a browser. Its answers pass through the given gate. */
async function oneAnswer(browser: Browser, gate: (route: Route, tries: number) => Promise<void>, timers?: Timers) {
  const table = await openTen(endpoint, "hunt", { timers });
  const page = await seatBrowser(browser, table.ids[4], table.code);
  const sent: string[] = [];
  await page.route(endpoint, route => {
    const request = route.request();
    if (request.method() !== "POST" || request.postDataJSON().type !== "respond") return route.continue();
    sent.push(request.postData()!);
    return gate(route, sent.length);
  });
  const views = await startTen(table);
  await expect(page.getByTestId("variant-choice").first()).toBeEnabled();
  return { table, page, sent, views };
}

test("an answer refused six times still arrives once and says it is sending", async ({ browser }) => {
  const { table, page, sent, views } = await oneAnswer(browser, (route, tries) => tries <= 6 ? refuse(route) : route.continue());
  await page.getByTestId("variant-choice").first().click();
  await expect(page.getByText("Sending your answer")).toBeVisible();
  await expect.poll(() => sent.length, { timeout: 25_000 }).toBe(7);
  await expect.poll(async () => (await table.read(4)).actions).toEqual([]);
  await expect(page.getByText("Sending your answer")).toBeHidden();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(new Set(sent).size).toBe(1);
  expect((await table.read(0)).revision).toBe(views[0].revision + 1);
  await page.context().close();
});

test("a reload while sending keeps the answer and delivers it without another tap", async ({ browser }) => {
  let open = false;
  const { table, page, sent, views } = await oneAnswer(browser, route => open ? route.continue() : refuse(route));
  await page.getByTestId("variant-choice").first().click();
  await expect.poll(() => sent.length).toBeGreaterThan(1);
  open = true;
  await page.reload();
  await expect.poll(async () => (await table.read(4)).actions).toEqual([]);
  expect(new Set(sent).size).toBe(1);
  expect((await table.read(0)).revision).toBe(views[0].revision + 1);
  // Nothing is left to resend once the server has it.
  const count = sent.length;
  await page.reload();
  await expect(page.getByTestId("variant-table")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(sent).toHaveLength(count);
  await page.context().close();
});

test("an answer that misses its deadline stops, explains itself and frees the next choice", async ({ browser }) => {
  const { page, sent } = await oneAnswer(browser, refuse, { vote: 5, team: 5, action: 5 });
  const table = page.getByTestId("variant-table");
  const wave = await table.getAttribute("data-wave");
  await page.getByTestId("variant-choice").first().click();
  await expect(page.getByRole("alert")).toContainText("ran out before your answer arrived", { timeout: 15_000 });
  await expect(table).not.toHaveAttribute("data-wave", wave!);
  const count = sent.length;
  await page.waitForTimeout(2500);
  expect(sent).toHaveLength(count);
  await expect(page.getByText("Sending your answer")).toBeHidden();
  await page.context().close();
});

test("a device clock that runs a minute fast still delivers a refused answer", async ({ browser }) => {
  const { table, page, sent } = await oneAnswer(browser, (route, tries) => tries <= 3 ? refuse(route) : route.continue());
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 60_000; });
  await page.getByTestId("variant-choice").first().click();
  await expect.poll(async () => (await table.read(4)).actions, { timeout: 15_000 }).toEqual([]);
  expect(new Set(sent).size).toBe(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.context().close();
});

/**
 * Five request slots for the whole table. Timings follow the stalled live game:
 * each slot starts slowly, and answers racing each other hold their slots longer.
 */
function fiveSlots() {
  const stats = { refused: 0, served: 0 };
  let busy = 0, cold = 5, answers = 0;
  return { stats, async gate(route: Route) {
    if (route.request().method() !== "POST") return route.continue();
    if (busy >= 5) { stats.refused++; return refuse(route); }
    const answer = route.request().postDataJSON().type === "respond" ? 1 : 0;
    busy++;
    answers += answer;
    try {
      await new Promise(done => setTimeout(done, 150 + (cold-- > 0 ? 1200 : 0) + answer * 450 * answers));
      await route.continue();
      stats.served++;
    } finally { busy--; answers -= answer; }
  } };
}

test("ten browsers finish Werewolf with only five request slots", async ({ browser }, info) => {
  test.setTimeout(180_000);
  const table = await openTen(endpoint, "hunt", { theme: "bay" });
  const slots = fiveSlots();
  const pages: Page[] = await Promise.all(table.ids.map(id => seatBrowser(browser, id, table.code)));
  await Promise.all(pages.map(page => page.route(endpoint, slots.gate)));
  const check = watch("hunt");
  let views: View[] = await startTen(table);
  let slowest = 0;
  while (views[0].phase !== "finished") {
    const pending = check(views);
    const { wave } = views[0].variantView!;
    const speaker = nominating(pending[0].variantView!) && pending.find(v => steer("good", v, views) > 0);
    const began = Date.now();
    // Each player taps once. The app must do the rest.
    await Promise.all((speaker ? [speaker] : pending).map(v => pages[v.me].locator(`[data-wave="${wave}"]`)
      .getByTestId("variant-choice").nth(steer("good", v, views)).click({ timeout: 20_000 })));
    await expect.poll(async () => {
      const next = await table.read(0);
      return next.phase === "finished" || next.variantView!.wave > wave;
    }, { timeout: 29_000 }).toBe(true);
    slowest = Math.max(slowest, Date.now() - began);
    views = await table.all();
  }
  check(views);
  expect(views[0].winner).toBe("good");
  expect(views.map(v => v.timeoutCount)).toEqual(Array(10).fill(0));
  expect(slots.stats.refused).toBeGreaterThan(0);
  await Promise.all(pages.map(page => expect(page.getByRole("heading", { name: "Game complete" })).toBeVisible({ timeout: 20_000 })));
  await info.attach("load", { body: JSON.stringify({ ...slots.stats, slowest }), contentType: "application/json" });
  console.log("five slots", JSON.stringify({ ...slots.stats, slowest }));
  await Promise.all(pages.map(page => page.context().close()));
});
