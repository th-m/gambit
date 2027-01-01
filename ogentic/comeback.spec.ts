import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { hosted, openRoom, origin, play, takeSeat } from "./hosted-seats";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });

async function seated(page: Page, code: string) {
  await expect(page).toHaveURL(origin + "/game/" + code);
  await expect(page.locator(".shared-table .dock .profile")).toContainText("Jay");
}

// Start a guest on one phone, then open the same room on another with nothing stored.
async function twoPhones(page: Page, browser: Browser, info: TestInfo) {
  await hosted(page, info);
  const room = await openRoom();
  await page.goto(origin + "/game/" + room.code);
  await takeSeat(page);
  await room.start();
  await seated(page, room.code);
  const other = await (await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } })).newPage();
  const state = await hosted(other, info, true);
  await other.goto(origin + "/game/" + room.code);
  const host = (type: string, extra = {}) => play(room.host, { type, code: room.code, ...extra });
  return { room, other, state, host };
}

async function askForSeat(page: Page, name = "Jay") {
  await page.getByTestId("return-by-name").click();
  await page.getByTestId("return-name").fill(name);
  await page.getByTestId("ask-return").click();
}

async function readNumber(page: Page) {
  await expect(page.getByTestId("return-number")).toHaveText(/^\d{4}$/);
  return page.getByTestId("return-number").innerText();
}

test("a guest returns from a new phone once the host enters its number", async ({ page, browser }, info) => {
  const { room, other, state, host } = await twoPhones(page, browser, info);
  await other.getByTestId("join-room").click();
  await expect(other.getByRole("alert")).toContainText("already started");
  await askForSeat(other, "Nobody");
  await expect(other.getByRole("alert").last()).toContainText("No guest seat");
  await other.getByTestId("return-name").fill("jay");
  await other.getByTestId("ask-return").click();
  const number = await readNumber(other);
  await expect(other.getByTestId("join-room")).toHaveCount(0);
  // A reload keeps the same request.
  await other.reload();
  expect(await readNumber(other)).toBe(number);

  const view = (await host("view")).json;
  const member = view.returns[0].member;
  expect(JSON.stringify(view)).not.toContain(number);
  const answer = { member, number, revision: view.revision };
  const early = await host("approveReturn", answer);
  expect(early.status).toBe(400);
  await expect(page.getByTestId("return-request")).toBeVisible({ timeout: 15_000 });
  await expect(async () => expect((await host("approveReturn", answer)).status).toBe(200)).toPass({ timeout: 25_000, intervals: [1000] });
  await seated(other, room.code);
  await other.reload();
  await seated(other, room.code);
  // The old phone is put out, and the table is told.
  await expect(page).toHaveURL(origin + "/", { timeout: 20_000 });
  await expect(page.getByRole("status")).toContainText("no longer available");
  expect((await host("view")).json.moved.member).toBe(member);
  expect(state.calls.filter(call => call === "/signup")).toHaveLength(1);
  expect(state.failures).toEqual([]);
});

test("the seated phone can refuse a stranger or move its own seat", async ({ page, browser }, info) => {
  const { room, other } = await twoPhones(page, browser, info);
  await askForSeat(other);
  await readNumber(other);
  const request = page.getByTestId("return-request");
  await expect(request).toContainText("your seat", { timeout: 15_000 });
  await page.getByTestId("answer-return").click();
  await page.getByTestId("refuse-return").click();
  await expect(request).toHaveCount(0);
  await expect(other.getByRole("alert")).toContainText("refused");
  await seated(page, room.code);

  await other.getByTestId("ask-return").click();
  const number = await readNumber(other);
  await page.getByTestId("answer-return").click({ timeout: 15_000 });
  await page.getByTestId("return-answer").fill(number === "0000" ? "0001" : "0000");
  await page.getByTestId("approve-return").click();
  await expect(page.getByRole("alert")).toContainText("isn’t the number");
  await page.getByTestId("return-answer").fill(number);
  await page.getByTestId("approve-return").click();
  await seated(other, room.code);
});
