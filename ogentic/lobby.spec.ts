import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { openRules } from "./eight";
import { ports } from "./ports";

const endpoint = ports(4417).apiOrigin + "/command";
const phone = { viewport: { width: 360, height: 800 } };

async function confirm(page: Page, name: string) {
  await page.getByTestId("player-name").fill(name);
  await page.getByTestId("confirm-name").click();
  await expect(page.locator(".seat-self")).toContainText(name);
  await expect(page.getByTestId("edit-name")).toBeVisible();
}

async function host(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("create-room")).toBeVisible();
  await expect(page.getByTestId("player-name")).toHaveCount(0);
  await page.getByTestId("create-room").click();
  await expect(page.getByTestId("start-game")).toBeDisabled();
  await confirm(page, "Alex");
  await expect(page.getByTestId("start-game")).toBeEnabled();
  return page.getByTestId("room-code").innerText();
}

async function join(page: Page, code: string) {
  await page.goto("/");
  await page.getByTestId("invitation-code").fill(code);
  await expect(page.getByTestId("player-name")).toHaveCount(0);
  await page.getByTestId("join-room").click();
  await expect(page).toHaveURL(new RegExp("/game/" + code + "$"));
}

// Visibility changes trigger a refresh, just like switching between real devices.
async function refresh(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

test("only players confirm names, an eligible successor inherits hosting, and a removed guest returns home", async ({ browser, page, request }) => {
  const code = await host(page);
  const guest = await browser.newPage(phone);
  const successor = await browser.newPage(phone);
  try {
    // Only the loopback adapter accepts this test flag. Hosted identity comes from Auth.
    await guest.route(endpoint, route => {
      const action = route.request().postDataJSON();
      return action.type === "join" ? route.continue({ postData: JSON.stringify({ ...action, guest: true }) }) : route.continue();
    });
    await join(guest, code);
    await expect(guest.getByTestId("player-name")).toBeVisible();
    await refresh(page);
    await expect(page.getByTestId("start-game")).toBeDisabled();
    const id = await guest.evaluate(() => localStorage.getItem("gambit-test-seat")!);
    const send = (body: object) => request.post(endpoint, {
      headers: { Authorization: "Bearer " + id }, data: { code, id: randomUUID(), ...body },
    });
    const { revision } = await (await send({ type: "view" })).json();
    expect((await send({ type: "start", revision })).status()).toBe(400);
    expect((await send({ type: "reserve", revision, name: "Fake" })).status()).toBe(400);
    await page.getByTestId("suggest-target").selectOption({ index: 1 });
    await page.getByTestId("suggest-name").fill("Robin");
    await page.getByTestId("suggest-player").click();
    await expect(page.locator(".roster")).toContainText("Robin");
    await refresh(guest);
    await expect(guest.getByTestId("player-name")).toHaveValue("Robin");
    await expect(page.getByTestId("start-game")).toBeDisabled();
    await guest.getByTestId("player-name").fill("aLeX");
    await expect(guest.getByTestId("confirm-name")).toBeDisabled();
    await guest.getByRole("button", { name: /Host pick.*Robin/ }).click();
    await confirm(guest, "Robin");
    await refresh(page);
    await expect(page.getByTestId("start-game")).toBeEnabled();
    await expect(page.getByTestId("remove-player")).toHaveCount(0);
    await join(successor, code);
    await confirm(successor, "Jules");
    await refresh(page);
    await expect(page.locator(".roster")).toContainText("Jules");
    await page.getByTestId("leave-room").click();
    await expect(page.getByTestId("create-room")).toBeVisible();
    await refresh(successor);
    await expect(successor.getByTestId("start-game")).toBeEnabled();
    await expect(successor.locator(".seat-self")).toContainText("Host");
    await refresh(guest);
    await expect(guest.locator(".roster")).not.toContainText("Alex");
    await expect(guest.getByTestId("start-game")).toHaveCount(0);

    await join(page, code);
    await expect(page.getByTestId("player-name")).toBeVisible();
    await refresh(successor);
    await expect(successor.getByTestId("start-game")).toBeDisabled();
    await successor.getByTestId("suggest-target").selectOption({ index: 2 });
    await successor.getByTestId("remove-player").click();
    await expect(successor.getByTestId("start-game")).toBeEnabled();
    await refresh(page);
    await expect(page.getByText("Your seat is no longer available.")).toBeVisible();
    await expect(page.getByTestId("create-room")).toBeVisible();
  } finally {
    await Promise.all([guest.close(), successor.close()]);
  }
});

test("reserved seats survive a full table, withdrawn and declined claims, and require confirmation after approval or assignment", async ({ browser, page }) => {
  await page.setViewportSize(phone.viewport);
  const code = await host(page);
  const guest = await browser.newPage(phone);
  const friend = await browser.newPage(phone);
  try {
    for (const name of ["Rowan", "River", "Kai", "Morgan"]) {
      await page.getByTestId("reserve-name").fill(name);
      await page.getByTestId("reserve-seat").click();
      await expect(page.locator(".seat-reserved")).toContainText([name]);
    }
    await expect(page.getByTestId("reserve-seat")).toHaveCount(0);
    await expect(page.getByTestId("start-game")).toBeDisabled();
    await join(guest, code);
    await expect(guest.getByText("Waiting for a seat")).toBeVisible();
    await expect(guest.getByTestId("player-name")).toHaveCount(0);
    await expect(guest.locator(".roster")).toHaveCount(0);
    const claim = guest.getByRole("button", { name: "Request Rowan" });
    await claim.click();
    await guest.getByTestId("withdraw-request").click();
    await claim.click();
    await refresh(page);
    await page.getByTestId("deny-claim").click();
    await expect(page.getByTestId("deny-claim")).toHaveCount(0);
    await refresh(guest);
    await claim.click();
    await refresh(page);
    await page.getByTestId("approve-claim").click();
    await expect(page.locator(".seat-reserved")).toHaveCount(3);
    await refresh(guest);
    await expect(guest.getByTestId("player-name")).toHaveValue("Rowan");
    await confirm(guest, "Rowan");
    await join(friend, code);
    await expect(friend.getByText("Waiting for a seat")).toBeVisible();
    await refresh(page);
    await page.getByTestId("assign-player").first().selectOption({ index: 1 });
    await page.getByTestId("assign-seat").first().click();
    await expect(page.locator(".seat-reserved")).toHaveCount(2);
    await refresh(friend);
    await expect(friend.getByTestId("player-name")).toHaveValue("River");
    for (const remaining of [1, 0]) {
      await page.getByTestId("release-seat").first().click();
      await expect(page.locator(".seat-reserved")).toHaveCount(remaining);
    }
    await expect(page.getByTestId("start-game")).toBeDisabled();
    await refresh(friend);
    await expect(friend.getByTestId("request-seat")).toHaveCount(0);
    await confirm(friend, "River");
    await refresh(page);
    await expect(page.getByTestId("start-game")).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await Promise.all([guest.close(), friend.close()]);
  }
});

test("a second tab resumes the same seat, unfinished edits never affect play, deliberate leave requires explicit reclaim", async ({ browser, page }) => {
  const code = await host(page);
  const guest = await browser.newPage(phone);
  const tab = await page.context().newPage();
  try {
    await join(guest, code);
    await confirm(guest, "Harper");
    await guest.getByTestId("edit-name").click();
    await confirm(guest, "Jay");
    await guest.getByTestId("edit-name").click();
    await guest.getByTestId("player-name").fill("Private draft");
    await tab.goto("/");
    await expect(tab).toHaveURL(page.url());
    await expect(tab.locator(".roster")).toContainText("Jay");
    await expect(tab.locator(".roster")).not.toContainText("Private draft");
    await tab.getByTestId("start-game").click();
    await expect(tab.getByTestId("action-clock")).toBeVisible();
    await refresh(guest);
    await expect(guest.getByTestId("player-name")).toHaveCount(0);
    await expect(guest.locator(".seat-self")).toContainText("Jay");
    const slot = await guest.locator(".seat-self").getAttribute("data-disguise");
    await guest.getByTestId("leave-game").click();
    await guest.getByTestId("confirm-leave").click();
    await expect(guest.getByTestId("rejoin-game")).toBeVisible();
    await guest.reload();
    await expect(guest.getByTestId("rejoin-game")).toBeVisible();
    await refresh(tab);
    await expect(tab.locator(`[data-disguise="${slot}"]`)).toContainText("Bot");
    await guest.getByTestId("rejoin-game").click();
    await expect(guest.locator(".seat-self")).toHaveAttribute("data-disguise", slot!);
    await expect(guest.locator(".seat-self")).not.toContainText("Bot");
    await refresh(tab);
    await expect(tab.locator(`[data-disguise="${slot}"]`)).not.toContainText("Bot");
    await guest.goto("/");
    await expect(guest).toHaveURL(new RegExp("/game/" + code + "$"));
    await expect(guest.locator(".seat-self")).toContainText("Jay");
  } finally {
    await Promise.all([guest.close(), tab.close()]);
  }
});

test("the server covers a missed five-second vote without taking the seat", async ({ page }) => {
  await host(page);
  await openRules(page);
  await page.getByTestId("timer-vote").fill("5");
  await page.getByTestId("timer-team").fill("47");
  await page.getByTestId("timer-action").fill("28");
  await expect(page.getByTestId("start-game")).toBeDisabled();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByTestId("start-game")).toBeEnabled();
  await page.reload();
  await expect(page.getByTestId("timer-vote")).toHaveValue("5");
  await expect(page.getByTestId("timer-team")).toHaveValue("47");
  await expect(page.getByTestId("timer-action")).toHaveValue("28");
  await page.getByTestId("start-game").click();
  await expect(page.getByTestId("action-clock")).toBeVisible();
  await expect(page.getByText(/A bot handled a missed move/)).toBeVisible({ timeout: 12000 });
  await expect(page.locator(".seat-self")).toContainText("Alex");
  await expect(page.locator(".seat-self")).not.toContainText("Bot");
});

test("simultaneous room choices in two tabs resolve to one membership, and another invitation cannot replace it", async ({ browser, page }) => {
  const second = await page.context().newPage();
  const outsider = await browser.newPage(phone);
  try {
    await page.goto("/");
    await expect(page.getByTestId("create-room")).toBeVisible();
    await second.goto("/");
    await expect(second.getByTestId("create-room")).toBeVisible();
    await Promise.all([page, second].map(tab => tab.getByTestId("create-room").click()));
    await expect(page.getByTestId("player-name")).toBeVisible();
    await expect(second.getByTestId("player-name")).toBeVisible();
    await expect(second).toHaveURL(page.url());
    const occupied = page.url();
    const invitation = await host(outsider);
    await second.goto("/game/" + invitation);
    await expect(second.getByRole("heading", { name: "You already have a seat" })).toBeVisible();
    await expect(second.getByTestId("join-room")).toHaveCount(0);
    await second.getByRole("link", { name: /Return to/ }).click();
    await expect(second).toHaveURL(occupied);
    await expect(second.getByTestId("player-name")).toBeVisible();
  } finally {
    await Promise.all([second.close(), outsider.close()]);
  }
});

test("expired membership and stale invitations explain why the lobby is gone", async ({ page }) => {
  let expired = true;
  await page.route(endpoint, route => {
    const { type } = route.request().postDataJSON();
    if (type === "active") {
      const json = { code: null, expired };
      expired = false;
      return route.fulfill({ json });
    }
    return route.fulfill({ status: 404, json: { error: "This lobby has expired. Create or join another room." } });
  });
  await page.goto("/");
  await expect(page.getByText(/expired after two hours/)).toBeVisible();
  await page.goto("/game/SAMPLE");
  await expect(page.getByTestId("create-room")).toBeVisible();
  await expect(page.getByText(/expired after two hours/)).toBeVisible();
  await expect(page.getByTestId("player-name")).toHaveCount(0);
});
