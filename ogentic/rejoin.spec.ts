import { expect, test, type Page } from "@playwright/test";
import { hosted, openRoom, origin, takeSeat } from "./hosted-seats";

test.use({ serviceWorkers: "block" });

const signOut = (page: Page) => page.getByRole("button", { name: "Sign out" }).click();
async function expectSeat(page: Page, code: string) {
  await expect(page).toHaveURL(origin + "/game/" + code);
  await expect(page.getByTestId("leave-game")).toBeVisible();
  await expect(page.locator(".seat-self")).toContainText("Jay");
}

test("a guest who signs out mid-game returns to the same seat", async ({ page }, info) => {
  const state = await hosted(page, info);
  const room = await openRoom();
  await page.goto(origin + "/game/" + room.code);
  await takeSeat(page);
  await room.start();
  await expectSeat(page, room.code);

  await signOut(page);
  await expect(page).toHaveURL(origin + "/");
  await expect(page.getByTestId("google-sign-in")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await page.reload();
  await page.getByTestId("return-to-seat").click();
  await expectSeat(page, room.code);
  await page.reload();
  await expectSeat(page, room.code);

  // Entering the room code again is the other natural way back.
  await signOut(page);
  await page.getByTestId("invitation-code").fill(room.code);
  await page.getByTestId("continue-room").click();
  await expect(page.getByTestId("join-room")).toHaveCount(0);
  // A passing outage must not cost the player the seat.
  state.refuseRefresh = 500;
  await page.getByTestId("return-to-seat").click();
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 45_000 });
  state.refuseRefresh = 0;
  await page.getByTestId("return-to-seat").click();
  await expectSeat(page, room.code);

  // Left to a bot first, then signed out: the reserved seat is still theirs.
  await page.getByTestId("leave-game").click();
  await page.getByTestId("confirm-leave").click();
  await expect(page.getByTestId("rejoin-game")).toBeVisible();
  await signOut(page);
  await page.getByTestId("return-to-seat").click();
  await page.getByTestId("rejoin-game").click();
  await expectSeat(page, room.code);
  expect(state.calls.filter(call => call === "/signup")).toHaveLength(1);
  expect(state.failures).toEqual([]);
});

test("signing out in one tab signs out the guest's other tab", async ({ page }, info) => {
  await hosted(page, info);
  const room = await openRoom();
  await page.goto(origin + "/game/" + room.code);
  await takeSeat(page);
  // Another tab clearing the shared session reaches this one as a storage event.
  await page.evaluate(code => {
    const { refresh_token } = JSON.parse(localStorage.getItem("sb-auth-auth-token")!);
    localStorage.setItem("gambit-held-seat", JSON.stringify({ code, guest: refresh_token }));
    localStorage.removeItem("sb-auth-auth-token");
    dispatchEvent(new StorageEvent("storage", { key: "sb-auth-auth-token", newValue: null }));
  }, room.code);
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await expect(page.locator(".seat-self")).toHaveCount(0);
  await expect(page.getByTestId("join-room")).toHaveCount(0);
  await page.getByTestId("return-to-seat").click();
  await expect(page.locator(".seat-self")).toContainText("Jay");
});

test("a guest seat that can no longer be restored says so and frees the join form", async ({ page }, info) => {
  const state = await hosted(page, info);
  const room = await openRoom();
  await page.goto(origin + "/game/" + room.code);
  await takeSeat(page);
  await signOut(page);
  await expect(page).toHaveURL(origin + "/");
  await expect(page.locator(".return-seat")).toBeVisible();
  await page.goto(origin + "/game/" + room.code);
  state.refuseRefresh = 400;
  await page.getByTestId("return-to-seat").click();
  await expect(page.getByRole("alert")).toContainText("can’t be restored");
  await expect(page.getByTestId("join-room")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("return-to-seat")).toHaveCount(0);
});

test("a guest without a room signs out completely", async ({ page }, info) => {
  const state = await hosted(page, info);
  const room = await openRoom();
  await page.goto(origin + "/game/" + room.code);
  await takeSeat(page);
  await page.getByTestId("leave-room").click();
  await expect(page.getByTestId("invitation-code")).toBeVisible();
  await signOut(page);
  await expect(page.getByTestId("google-sign-in")).toBeVisible();
  await expect(page.getByTestId("return-to-seat")).toHaveCount(0);
  expect(state.calls).toContain("/logout");
});

test("an account that signs out mid-game is sent back to sign in, not seated as a new guest", async ({ page }, info) => {
  const state = await hosted(page, info);
  const room = await openRoom();
  await page.goto(origin);
  await page.getByTestId("google-sign-in").click();
  await page.getByTestId("invitation-code").fill(room.code);
  await takeSeat(page);
  await room.start();
  await expectSeat(page, room.code);

  await signOut(page);
  await expect(page).toHaveURL(origin + "/");
  await expect(page.locator(".return-seat")).toContainText(room.code);
  await page.goto(origin + "/game/" + room.code);
  await expect(page.locator(".return-seat")).toContainText("same way");
  await expect(page.getByTestId("join-room")).toHaveCount(0);
  await page.getByTestId("sign-in-to-return").click();
  await page.getByTestId("google-sign-in").click();
  await expectSeat(page, room.code);
  expect(state.calls).not.toContain("/signup");

  // Someone else on this browser can still join as themselves.
  await signOut(page);
  await expect(page).toHaveURL(origin + "/");
  await expect(page.locator(".return-seat")).toBeVisible();
  await page.goto(origin + "/game/" + room.code);
  await page.getByRole("button", { name: "Join as someone else" }).click();
  await expect(page.getByTestId("join-room")).toBeVisible();
  expect(state.failures).toEqual([]);
});
