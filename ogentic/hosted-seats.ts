import { expect, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { ports } from "./ports";

export const origin = "https://gambit.invalid";
const auth = "https://auth.gambit.invalid";

type Command = { type: string; [key: string]: unknown };

// Seats live on the local Rust server, which trusts a UUID as the bearer.
export async function play(seat: string, command: Command) {
  const response = await fetch(ports(4417).apiOrigin + "/command", {
    method: "POST", body: JSON.stringify({ id: randomUUID(), tableVersion: 2, ...command }),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + seat },
  });
  return { status: response.status, json: await response.json() };
}

// Run the hosted build against a stand-in for Supabase Auth. As in the real service, a
// guest's ID exists only in its session, sign-out revokes that session for good, and
// signing in to an account always returns the same ID.
export async function hosted(page: Page, info: TestInfo, built = false) {
  const out = info.outputPath("hosted");
  if (!built) execFileSync("bun", ["--no-env-file", "--bun", "vite", "build", "--config", "preview/vite.config.ts", "--outDir", out], {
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
      return route.fulfill(user ? await play(user.id, { ...req.postDataJSON(), guest: user.is_anonymous }) : { status: 401, json: { error: "Sign in to play" } });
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

export async function openRoom() {
  const host = randomUUID();
  const room = (await play(host, { type: "create" })).json;
  await play(host, { type: "confirm", code: room.code, revision: room.revision, name: "Alex" });
  return { host, code: room.code as string, async start() {
    const { json } = await play(host, { type: "view", code: room.code });
    const started = await play(host, { type: "start", code: room.code, revision: json.revision });
    expect(started.status).toBe(200);
  } };
}

export async function takeSeat(page: Page) {
  await page.getByTestId("join-room").click();
  await page.getByTestId("player-name").fill("Jay");
  await page.getByTestId("confirm-name").click();
  await expect(page.getByTestId("edit-name")).toBeVisible();
}
