import { test, expect, type Browser, type WebSocketRoute } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { ports } from "./ports";
import { openTen, startTen } from "./ten";

// Supabase confirms a channel first and starts sending database changes later.
// Hold that second message back to change the table inside the gap.
const origin = "https://gambit.invalid";
const auth = "https://auth.gambit.invalid";
const endpoint = ports(4417).apiOrigin + "/command";
let out = "";

test.beforeAll(({}, info) => {
  out = info.outputPath("hosted");
  execFileSync("bun", ["--no-env-file", "--bun", "vite", "build", "--config", "preview/vite.config.ts", "--outDir", out], {
    env: { ...process.env, VITE_LOCAL_GAME: "false", VITE_API_URL: origin, VITE_SUPABASE_URL: auth, VITE_SUPABASE_ANON_KEY: "test-only-public-key" },
    stdio: "pipe",
  });
});

/** Seat 4 plays in the hosted app, with the real client and a simulated channel. */
async function seatFour(browser: Browser) {
  const table = await openTen(endpoint, "hunt");
  const context = await browser.newContext({ baseURL: origin, serviceWorkers: "block" });
  const user = { id: table.ids[4], aud: "authenticated", is_anonymous: true, app_metadata: {}, user_metadata: {} };
  await context.addInitScript(session => localStorage.setItem("sb-auth-auth-token", JSON.stringify(session)), {
    access_token: "fixture-session", refresh_token: "fixture-refresh", token_type: "bearer",
    expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user,
  });
  const page = await context.newPage();
  const live = { joins: 0, views: 0, ready: () => {}, drop: () => {} };
  await page.routeWebSocket(url => url.href.startsWith("wss://auth.gambit.invalid/realtime/"), (socket: WebSocketRoute) => {
    socket.onMessage(raw => {
      const [joinRef, ref, topic, event, payload] = JSON.parse(String(raw));
      const reply = (response: object) => socket.send(JSON.stringify([joinRef, ref, topic, "phx_reply", { status: "ok", response }]));
      if (event !== "phx_join") return reply({});
      const changes = payload.config.postgres_changes.map((filter: object, i: number) => ({ ...filter, id: i + 1 }));
      reply({ postgres_changes: changes });
      live.ready = () => socket.send(JSON.stringify([joinRef, null, topic, "system",
        { channel: topic, extension: "postgres_changes", message: "Subscribed to PostgreSQL", status: "ok" }]));
      live.drop = () => void socket.close({ code: 1011 });
      live.joins++;
    });
  });
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === origin + "/command" && request.method() === "POST") {
      expect(request.headers().authorization).toBe("Bearer fixture-session");
      const response = await fetch(endpoint, { method: "POST", body: request.postData(),
        headers: { "content-type": "application/json", authorization: "Bearer " + table.ids[4] } });
      if (request.postDataJSON().type === "view") live.views++;
      return route.fulfill({ status: response.status, json: await response.json() });
    }
    if (url.origin === origin && url.pathname.startsWith("/game/")) return route.fulfill({ path: join(out, "index.html") });
    if (url.origin === origin && /^\/(assets\/[\w.-]+|google-sign-in\.svg)$/.test(url.pathname)) return route.fulfill({ path: join(out, url.pathname) });
    return route.abort();
  });
  await page.goto("/game/" + table.code);
  await expect.poll(() => live.joins).toBe(1);
  await expect.poll(() => live.views).toBeGreaterThan(0);
  return { table, page, live, context };
}

test("a game that starts while live updates are connecting appears at once", async ({ browser }) => {
  const { table, page, live, context } = await seatFour(browser);
  await startTen(table);
  live.ready();
  await expect(page.getByTestId("variant-table")).toBeVisible({ timeout: 1800 });
  // Once connected, the backup refresh stays slow.
  const views = live.views;
  await page.waitForTimeout(5000);
  expect(live.views).toBe(views);
  await context.close();
});

test("the table keeps refreshing quickly until live updates are ready", async ({ browser }) => {
  const { table, page, context } = await seatFour(browser);
  await startTen(table);
  await expect(page.getByTestId("variant-table")).toBeVisible({ timeout: 6000 });
  await context.close();
});

test("a change missed while reconnecting appears when live updates return", async ({ browser }) => {
  const { table, page, live, context } = await seatFour(browser);
  live.ready();
  await page.waitForTimeout(1200);
  live.drop();
  await expect.poll(() => live.joins, { timeout: 20_000 }).toBe(2);
  // Start just after a refresh so only the ready signal can reveal it in time.
  const views = live.views;
  await expect.poll(() => live.views, { timeout: 4000 }).toBeGreaterThan(views).catch(() => {});
  await startTen(table);
  live.ready();
  await expect(page.getByTestId("variant-table")).toBeVisible({ timeout: 1800 });
  await context.close();
});
