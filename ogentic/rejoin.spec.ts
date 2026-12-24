import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { ports } from "./ports";

const origin = "https://gambit.invalid";
const auth = "https://auth.gambit.invalid";
test.use({ serviceWorkers: "block" });

type Command = { type: string; [key: string]: unknown };

// Seats live on the local Rust server, which trusts a UUID as the bearer.
async function play(seat: string, command: Command) {
  const response = await fetch(ports(4417).apiOrigin + "/command", {
    method: "POST", body: JSON.stringify({ id: randomUUID(), ...command }),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + seat },
  });
  return { status: response.status, json: await response.json() };
}

// Run the hosted build against a stand-in for Supabase Auth. As in the real service, a
// guest's ID exists only in its session, sign-out revokes that session for good, and
// signing in to an account always returns the same ID.
async function hosted(page: Page, info: TestInfo) {
  const out = info.outputPath("hosted");
  execFileSync("bun", ["--no-env-file", "--bun", "vite", "build", "--config", "preview/vite.config.ts", "--outDir", out], {
    env: { ...process.env, VITE_LOCAL_GAME: "false", VITE_API_URL: origin, VITE_SUPABASE_URL: auth, VITE_SUPABASE_ANON_KEY: "test-only-public-key" },
    stdio: "pipe",
  });
  type User = { id: string; is_anonymous: boolean };
  const account: User = { id: randomUUID(), is_anonymous: false };
  const access = new Map<string, User>();
  const refresh = new Map<string, User>();
  const state = { calls: [] as string[], failures: [] as string[], refuseRefresh: 0, account };
  function issue(user: User) {
    const session = { access_token: randomUUID(), refresh_token: randomUUID() };
    access.set(session.access_token, user);
    refresh.set(session.refresh_token, user);
    return { ...session, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  }
  page.on("pageerror", error => state.failures.push(error.message));
  await page.routeWebSocket("**/*", () => {});
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    const bearer = req.headers().authorization?.slice("Bearer ".length) ?? "";
    if (url.origin === origin && req.method() === "GET") {
      if (url.pathname === "/" || /^\/game\/[A-Z2-9]+$/.test(url.pathname)) return route.fulfill({ path: join(out, "index.html") });
      if (/^\/(assets\/[\w.-]+|google-sign-in\.svg)$/.test(url.pathname)) return route.fulfill({ path: join(out, url.pathname) });
    }
    if (url.href === origin + "/command") {
      const user = access.get(bearer);
      return route.fulfill(user ? await play(user.id, req.postDataJSON()) : { status: 401, json: { error: "Sign in to play" } });
    }
    if (url.origin === auth) {
      const headers = { "access-control-allow-origin": origin, "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST" };
      if (req.method() === "OPTIONS") return route.fulfill({ headers });
      const path = url.pathname.slice("/auth/v1".length);
      const grant = url.searchParams.get("grant_type");
      state.calls.push(grant ?? path);
      if (path === "/signup") return route.fulfill({ headers, json: issue({ id: randomUUID(), is_anonymous: true }) });
      if (path === "/authorize") return route.fulfill({ contentType: "text/html",
        body: `<script>location.replace(${JSON.stringify(origin + "/?code=test-return")})</script>` });
      if (grant === "pkce") return route.fulfill({ headers, json: issue(account) });
      if (grant === "refresh_token") {
        const token = req.postDataJSON().refresh_token;
        const user = refresh.get(token);
        if (state.refuseRefresh || !user) return route.fulfill({ headers, status: state.refuseRefresh || 400,
          json: { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" } });
        refresh.delete(token);
        return route.fulfill({ headers, json: issue(user) });
      }
      if (path === "/logout") {
        const user = access.get(bearer);
        for (const sessions of [access, refresh]) for (const [key, value] of sessions) if (value === user) sessions.delete(key);
        return route.fulfill({ headers, status: 204 });
      }
    }
    state.failures.push(req.method() + " " + url.pathname);
    return route.abort();
  });
  return state;
}

async function openRoom() {
  const host = randomUUID();
  const room = (await play(host, { type: "create" })).json;
  await play(host, { type: "confirm", code: room.code, revision: room.revision, name: "Alex" });
  return { code: room.code as string, async start() {
    const { json } = await play(host, { type: "view", code: room.code });
    const started = await play(host, { type: "start", code: room.code, revision: json.revision });
    expect(started.status).toBe(200);
  } };
}

async function takeSeat(page: Page) {
  await page.getByTestId("join-room").click();
  await page.getByTestId("player-name").fill("Jay");
  await page.getByTestId("confirm-name").click();
  await expect(page.getByTestId("edit-name")).toBeVisible();
}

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
