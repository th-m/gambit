import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { hostedTarget, preview, publicKey } from "./hosted-config";
import { join } from "node:path";

const origin = "https://gambit.invalid";
const auth = "https://auth.gambit.invalid";
function buildHosted(out: string) {
  execFileSync("bun", ["--bun", "vite", "build", "--config", "preview/vite.config.ts", "--outDir", out], {
    env: {
      ...process.env, VITE_LOCAL_GAME: "false", VITE_API_URL: origin,
      VITE_SUPABASE_URL: auth, VITE_SUPABASE_ANON_KEY: "test-only-public-key",
    },
    stdio: "pipe",
  });
}

// Exercise the real SPA and Supabase client with a simulated provider.
// The local game server bypasses sign-in, so build a separate hosted bundle
// and keep every request inside this test, including OAuth and logout.
test("hosted Google sign-in exchanges PKCE, survives reload and signs out", async ({ page }, info) => {
  const out = info.outputPath("hosted");
  buildHosted(out);
  const failures: string[] = [];
  page.on("pageerror", () => { failures.push("browser error"); });
  let challenge = "";
  let exchanged = false;
  let loggedOut = false;
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin && req.method() === "GET") {
      if (url.pathname === "/") return route.fulfill({ path: join(out, "index.html") });
      if (/^\/(assets\/[\w.-]+|google-sign-in\.svg)$/.test(url.pathname)) {
        return route.fulfill({ path: join(out, url.pathname) });
      }
    }
    const headers = { "access-control-allow-origin": origin };
    if (url.href === origin + "/command" && req.method() === "POST" &&
        req.headers().authorization === "Bearer fixture-session" && req.postDataJSON().type === "active") {
      return route.fulfill({ json: { code: null } });
    }
    if (url.origin === auth) {
      if (req.method() === "OPTIONS") return route.fulfill({ headers: {
        ...headers, "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST",
      } });
      if (url.pathname === "/auth/v1/authorize") {
        const args = url.searchParams;
        expect(args.get("redirect_to")).toBe(origin + "/");
        expect(args.get("provider")).toBe("google");
        expect(args.get("code_challenge_method")?.toLowerCase()).toBe("s256");
        challenge = args.get("code_challenge")!;
        expect(challenge).toHaveLength(43);
        // Playwright only routes the first request in a redirect chain. Start
        // a new navigation so Chromium keeps the callback inside the fixture.
        return route.fulfill({
          contentType: "text/html",
          body: `<script>location.replace(${JSON.stringify(origin + "/?code=test-return")})</script>`,
        });
      }
      if (url.pathname === "/auth/v1/token") {
        const body = req.postDataJSON();
        expect(url.searchParams.get("grant_type")).toBe("pkce");
        expect(body.auth_code).toBe("test-return");
        expect(createHash("sha256").update(body.code_verifier).digest("base64url")).toBe(challenge);
        expect(exchanged).toBe(false);
        exchanged = true;
        return route.fulfill({ headers, json: {
          access_token: "fixture-session", refresh_token: "fixture-refresh", token_type: "bearer",
          expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: "test-host", is_anonymous: false, app_metadata: { provider: "google" } },
        } });
      }
      if (url.pathname === "/auth/v1/logout") {
        loggedOut = true;
        return route.fulfill({ headers, status: 204 });
      }
    }
    failures.push(req.method() + " " + url.pathname);
    return route.abort();
  });
  await page.goto(origin + "/?error=access_denied&error_description=private-detail");
  await expect(page.getByRole("alert")).toContainText("Sign-in didn’t finish");
  await expect(page.getByRole("alert")).not.toContainText("private-detail");
  await expect(page).toHaveURL(origin + "/");
  await expect(page.locator('a[href="/sms-preview"]')).toBeVisible();
  await page.getByText("Use email instead").click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  const google = page.getByRole("button", { name: "Sign in with Google" });
  await google.click();
  await expect(page.getByTestId("create-room")).toBeVisible();
  await expect(page.getByTestId("player-name")).toHaveCount(0);
  await expect(page.locator(".lobby-notice")).toContainText("full sign-in");
  expect(exchanged).toBe(true);
  await expect(page).toHaveURL(origin + "/");
  await page.reload();
  await expect(page.getByTestId("create-room")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(google).toBeVisible();
  expect(loggedOut).toBe(true);
  await page.reload();
  await expect(google).toBeVisible();
  expect(failures).toEqual([]);
});

test("restored accounts see editable local suggestions while the roster uses server labels", async ({ page }, info) => {
  const out = info.outputPath("hosted");
  buildHosted(out);
  const failures: string[] = [];
  let label = "";
  let suggestion = "";
  let revision = 1;
  await page.routeWebSocket("**/*", socket => {
    if (!socket.url().startsWith("wss://auth.gambit.invalid/realtime/")) failures.push("unexpected socket");
  });
  await page.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin && req.method() === "GET") {
      if (["/", "/game/HARBOR"].includes(url.pathname)) return route.fulfill({ path: join(out, "index.html") });
      if (/^\/(assets\/[\w.-]+|google-sign-in\.svg)$/.test(url.pathname)) return route.fulfill({ path: join(out, url.pathname) });
    }
    if (url.href === origin + "/command" && req.headers().authorization === "Bearer fixture-session") {
      const body = req.postDataJSON();
      // The profile and unsaved draft must never be part of discovery or room reads.
      const allowed = body.type === "view" && body.tableVersion === 2 ? ["id", "type", "code", "tableVersion"] : ["id", "type", "code"];
      if (Object.keys(body).some(key => !allowed.includes(key))) failures.push("extra request fields");
      if (body.type === "active") return route.fulfill({ json: { code: "HARBOR" } });
      if (body.type === "view" && body.code === "HARBOR") return route.fulfill({ json: {
        code: body.code, revision, phase: "lobby", theme: "court", mode: "single", host: 0, me: 1, size: 5,
        actions: ["leave"], team: [], log: [], reservations: [], waiters: [],
        players: [
          { name: "Alex", member: 1, disguise: 1, alive: true, bot: false, confirmed: true },
          { name: suggestion || label, member: 2, disguise: 2, alive: true, bot: false, confirmed: false, suggestion },
        ],
      } });
    }
    failures.push(req.method() + " " + url.pathname);
    return route.abort();
  });
  await page.goto(origin);
  const confirmed = "2026-01-01T00:00:00Z";
  async function restore(identity: object, contact: string) {
    label = contact;
    suggestion = "";
    revision++;
    await page.evaluate(user => localStorage.setItem("sb-auth-auth-token", JSON.stringify({
      access_token: "fixture-session", refresh_token: "fixture-refresh", token_type: "bearer",
      expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    })), { id: "member-" + revision, is_anonymous: false, ...identity });
    await page.goto(origin);
    await expect(page).toHaveURL(origin + "/game/HARBOR");
    await expect(page.locator(".seat-self")).toContainText(label);
  }
  const editor = page.getByTestId("player-name");
  const email = "robin@example.org";
  await restore({ app_metadata: { provider: "google" }, user_metadata: { full_name: "Robin Vale" },
    email, email_confirmed_at: confirmed }, email);
  await expect(editor).toHaveValue("Robin Vale");
  await expect(page.locator(".roster")).not.toContainText("Robin Vale");
  await page.getByRole("button", { name: email, exact: true }).click();
  await expect(editor).toHaveValue(email);
  await editor.fill("Unsent");
  suggestion = "Rory";
  revision++;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".seat-self")).toContainText("Rory");
  await expect(editor).toHaveValue("Unsent");
  await page.reload();
  await expect(editor).toHaveValue("Rory");
  await expect(page.locator(".roster")).not.toContainText(email);
  for (const address of ["robin@another.invalid", "robin@an-unusually-long-domain.example.org", "a".repeat(40) + "@example.org"]) {
    await restore({ email: address, email_confirmed_at: confirmed }, address);
    await expect(editor).toHaveValue(address.split("@")[0].slice(0, 32));
    if (address.length > 32) await expect(page.getByRole("button", { name: address })).toHaveCount(0);
  }
  await restore({ phone: "12025550136", phone_confirmed_at: confirmed }, "+12025550136");
  await expect(editor).toHaveValue("+12025550136");
  await restore({ email }, "Player #2");
  await expect(editor).toHaveValue("");
  await expect(page.locator(".seat-card")).not.toContainText(email);
  expect(failures).toEqual([]);
});

const production = {
  GAMBIT_ENVIRONMENT: "production", GAMBIT_RELEASE: "a".repeat(40),
  GAMBIT_ORIGIN: "https://table.gambit.invalid", VITE_LOCAL_GAME: "false",
  VITE_API_URL: "https://fixture.execute-api.us-west-2.amazonaws.com",
  VITE_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  VITE_SUPABASE_ANON_KEY: "sb_publishable_fixture",
};
test("production build rejects preview targets, local seats, private keys and implicit live SMS", () => {
  const { GAMBIT_ORIGIN, VITE_SUPABASE_URL } = production;
  const target = hostedTarget(production);
  expect(target).toMatchObject({ environment: "production", origin: GAMBIT_ORIGIN, sms: "paused" });
  for (const override of [
    { GAMBIT_ENVIRONMENT: "preview" }, { GAMBIT_RELEASE: "", AWS_COMMIT_ID: production.GAMBIT_RELEASE },
    { GAMBIT_ORIGIN: "https://preview-d7cp--gambit-preview.amplify.app" },
    { GAMBIT_ORIGIN: GAMBIT_ORIGIN + "/game" }, { VITE_LOCAL_GAME: "true" },
    { VITE_API_URL: preview.api }, { VITE_SUPABASE_URL: preview.project + "/" },
    { GAMBIT_SMS_DELIVERY: "enabled" }, { GAMBIT_SMS_DELIVERY: "enabled", GAMBIT_SMS_PRODUCTION_ORIGIN: origin },
  ]) expect(() => hostedTarget({...production, ...override})).toThrow();
  expect(() => publicKey("sb_secret_fixture", VITE_SUPABASE_URL)).toThrow();
  const role = Buffer.from(JSON.stringify({role: "service_role", ref: "abcdefghijklmnopqrst"})).toString("base64url");
  expect(() => publicKey("a." + role + ".b", VITE_SUPABASE_URL)).toThrow();
});

test("production defaults to Google and guest entry, with a public but inert SMS disclosure", async ({ page }, info) => {
  const out = info.outputPath("production");
  const { GAMBIT_ORIGIN: site, VITE_SUPABASE_URL: project } = production;
  const build = (values: Record<string, string>) => execFileSync("bun",
    ["--no-env-file", "--bun", "vite", "build", "--config", "preview/vite.config.ts", "--outDir", out],
    { env: { ...process.env, ...production, AWS_COMMIT_ID: "", GAMBIT_EMAIL_SIGN_IN: "paused", ...values }, stdio: "pipe" });
  build({GAMBIT_SMS_DELIVERY: "enabled", GAMBIT_SMS_PRODUCTION_ORIGIN: site});
  expect(readFileSync(join(out, "sms-preview.html"), "utf8")).toContain("connect-src " +
    production.VITE_API_URL + "/sms/consent " + project + "/auth/v1/; form-action 'none'");
  build({GAMBIT_SMS_DELIVERY: "paused"});
  const consent = readFileSync(join(out, "sms-preview.html"), "utf8");
  expect(consent).toContain("connect-src 'none'; form-action 'none'");
  expect(consent).not.toContain("<script");
  const unexpected: string[] = [];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === site && route.request().method() === "GET") {
      if (url.pathname === "/") return route.fulfill({ path: join(out, "index.html") });
      if (url.pathname === "/sms-preview") return route.fulfill({ path: join(out, "sms-preview.html") });
      if (/^\/(assets\/[\w.-]+|google-sign-in\.svg)$/.test(url.pathname)) return route.fulfill({ path: join(out, url.pathname) });
    }
    if (url.origin === project && url.pathname === "/auth/v1/authorize" &&
        url.searchParams.get("provider") === "google" && url.searchParams.get("redirect_to") === site + "/") {
      return route.fulfill({contentType: "text/html", body: "Production OAuth fixture"});
    }
    unexpected.push(url.pathname);
    return route.abort();
  });
  await page.goto(site + "/sms-preview");
  await expect(page.getByRole("checkbox")).toBeDisabled();
  await expect(page.locator("#request-code button")).toBeDisabled();
  await expect(page.getByText(/Message and data rates may apply/)).toBeVisible();
  await page.goto(site);
  await expect(page.getByTestId("invitation-code")).toBeVisible();
  await expect(page.locator('a[href="/sms-preview"], .email-sign-in')).toHaveCount(0);
  await expect(page.getByRole("link", {name:"SMS consent and terms"})).toBeVisible();
  await page.getByTestId("google-sign-in").click();
  await expect(page.getByText("Production OAuth fixture")).toBeVisible();
  expect(unexpected).toEqual([]);
});
