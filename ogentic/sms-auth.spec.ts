import { ports } from "./ports";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { playEight } from "./eight";
import { isolatedAuth } from "./sms-fixture";

const origin = "https://gambit.invalid";
const auth = "https://auth.gambit.invalid";
const phone = "+12025550193";
const valid = "012345";
const env = { ...process.env, VITE_LOCAL_GAME: "false", VITE_API_URL: origin,
  VITE_SUPABASE_URL: auth, VITE_SUPABASE_ANON_KEY: "test-only-public-key" };
const build = ["--no-env-file", "--bun", "vite", "build", "--config", "preview/vite.config.ts", "--mode", "sms-offline"];
test.use({ serviceWorkers: "block" });

test("offline SMS build refuses other Auth endpoints", ({}, info) => {
  expect(() => execFileSync("bun", [...build, "--outDir", info.outputPath("blocked")], {
    env: { ...env, VITE_SUPABASE_URL: "https://other.invalid" }, stdio: "pipe",
  })).toThrow(/require isolated/);
});

async function setup(page: Page, info: TestInfo, useAuth = false) {
  const out = info.outputPath("sms");
  execFileSync("bun", [...build, "--outDir", out], { env, stdio: "pipe" });
  const html = readFileSync(join(out, "sms-preview.html"), "utf8");
  expect(html).toContain("connect-src " + origin + "/sms/consent " + auth + "/auth/v1/; form-action 'none'");
  const routes = await intercept(page, out, useAuth);
  const mobile = page.getByLabel("US mobile number");
  const consent = page.getByRole("checkbox");
  const send = page.getByRole("button", { name: /^Send code/ });
  const code = page.getByLabel("Six-digit code");
  const verify = page.getByRole("button", { name: "Verify and sign in" });
  const alert = page.getByRole("alert");
  await page.goto(origin);
  await page.getByRole("link", { name: "Sign in by text" }).click();
  await expect(send).toBeEnabled();
  return { mobile, consent, send, code, verify, alert, ...routes };
}

async function intercept(page: Page, out: string, useAuth: boolean) {
  let seat = randomUUID();
  const calls: string[] = [];
  const failures: string[] = [];
  const state = { reject: 0, created: false, receipts: 0, failConsent: false };
  let authorization = "";
  page.on("pageerror", () => failures.push("page error"));
  await page.routeWebSocket("**/*", socket => {
    if (!socket.url().startsWith("wss://auth.gambit.invalid/realtime/")) failures.push("unexpected socket");
  });
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.href.includes(phone.slice(1)) || url.href.includes(valid)) failures.push("private URL");
    if (url.origin === origin && req.method() === "GET") {
      if (url.pathname === "/sms-preview") return route.fulfill({ path: join(out, "sms-preview.html") });
      if (url.pathname === "/" || /^\/game\/[A-Z2-9]+$/.test(url.pathname)) {
        return route.fulfill({ path: join(out, "index.html") });
      }
      if (/^\/(assets\/[\w.-]+|google-sign-in\.svg)$/.test(url.pathname)) {
        return route.fulfill({ path: join(out, url.pathname) });
      }
    }
    if (url.href === origin + "/sms/consent" && req.method() === "POST") {
      const body = req.postDataJSON();
      expect(body).toEqual({ requestId: expect.any(String), accepted: true,
        disclosureVersion: "gambit-sms-2026-12-17-v1", phone });
      if (state.failConsent) return route.fulfill({ status: 503, json: {} });
      state.receipts++;
      return route.fulfill({ json: { requestId: body.requestId, delivery: "offline" } });
    }
    const bearer = req.headers().authorization;
    if (url.href === origin + "/command" && req.method() === "POST" &&
        bearer === "Bearer guest-session" && req.postDataJSON().type === "active") {
      return route.fulfill({ json: { code: null } });
    }
    if (url.href === origin + "/command" && req.method() === "POST" && authorization && bearer === authorization) {
      // Only map the session issued in this test to a disposable Rust seat.
      const cmd = req.postDataJSON();
      if (cmd.type === "create") state.created = true;
      const response = await fetch(ports(4417).apiOrigin + "/command", {
        method: "POST", redirect: "error", body: JSON.stringify(cmd),
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + seat },
      });
      return route.fulfill({ status: response.status, json: await response.json() });
    }
    if (url.origin === auth && /^\/auth\/v1\/(otp|verify|logout|signup)$/.test(url.pathname)) {
      const headers = { "access-control-allow-origin": origin, "access-control-allow-headers": "*",
        "access-control-allow-methods": "POST" };
      if (req.method() === "OPTIONS") return route.fulfill({ headers });
      expect(req.method()).toBe("POST");
      const path = url.pathname.slice("/auth/v1".length);
      const body = req.postData() ? req.postDataJSON() : {};
      calls.push(path);
      if (path === "/otp") expect(state.receipts).toBe(calls.filter(call => call === "/otp").length);
      if (path === "/otp") expect(body).toMatchObject({ phone, channel: "sms", create_user: true });
      if (path === "/verify") expect(body).toMatchObject({ phone, type: "sms", token: expect.stringMatching(/^\d{6}$/) });
      if (path === "/logout") expect(bearer === authorization && !!authorization).toBeTruthy();
      if (state.reject) return route.fulfill({ headers, status: state.reject, json: { msg: "private detail " + phone } });
      if (useAuth && process.env.GAMBIT_OFFLINE_DB) {
        const reply = isolatedAuth(path, body, bearer);
        if ((path === "/verify" || path === "/signup") && reply.status === 200) {
          const session = JSON.parse(reply.body);
          if (path === "/signup") expect(session.user.is_anonymous).toBe(true);
          else expect(!!session.user.phone_confirmed_at && !session.user.is_anonymous).toBeTruthy();
          seat = session.user.id;
          authorization = "Bearer " + session.access_token;
        }
        return route.fulfill({ ...reply, headers, contentType: "application/json" });
      }
      if (path === "/signup") return route.abort();
      if (path === "/logout") return route.fulfill({ status: 204, headers });
      if (path === "/otp") return route.fulfill({ headers, json: {} });
      if (body.token !== valid) return route.fulfill({ headers, status: 403,
        json: { error_code: "otp_expired", msg: "private detail " + phone } });
      authorization = "Bearer fixture-host";
      return route.fulfill({ headers, json: {
        access_token: "fixture-host", refresh_token: "fixture-refresh", expires_in: 3600, token_type: "bearer",
        user: { id: seat, is_anonymous: false, app_metadata: { provider: "phone" } },
      } });
    }
    failures.push(req.method() + " " + url.pathname);
    return route.abort();
  });
  return { calls, failures, state };
}

test("SMS host verifies a leading-zero code, reloads, creates a room and signs out", async ({ page, browser }, info) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 375, height: 812 });
  const { mobile, consent, send, code, verify, alert, calls, failures, state } = await setup(page, info, true);
  await page.screenshot({ path: info.outputPath("request-mobile.png"), fullPage: true });
  await mobile.fill("(202) 555-0193");
  await send.click();
  expect(calls).toEqual([]);
  await consent.check();
  await send.click();
  await expect(code).toBeFocused();
  await expect(page.locator("#destination")).toContainText("0193");
  await expect(page.locator("body")).not.toContainText(phone);
  await expect(page.locator("#mobile")).toHaveValue("");
  await expect(code).toHaveAttribute("autocomplete", "one-time-code");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("verify-mobile.png"), fullPage: true });
  expect(await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)]
    .some(item => String(item).includes("2025550193")))).toBe(false);
  await code.fill("12345");
  await verify.click();
  expect(calls).toEqual(["/otp"]);
  await code.fill("999999");
  await verify.click();
  await expect(alert).toContainText("incorrect or expired");
  await expect(alert).not.toContainText("private detail");
  await expect(code).toHaveValue("");
  await code.fill(valid);
  await code.press("Enter");
  await expect(page.getByTestId("create-room")).toBeVisible({ timeout: 15000 });
  await expect(page).toHaveURL(origin + "/");
  await page.reload();
  if (process.env.GAMBIT_OFFLINE_DB) {
    // The optional Docker run exercises real Auth for all eight seats.
    const guests: Page[] = [];
    try {
      for (let i = 0; i < 7; i++) {
        guests.push(await browser.newPage({ serviceWorkers: "block", viewport: { width: 390, height: 844 } }));
      }
      const checks = await Promise.all(guests.map(guest => intercept(guest, info.outputPath("sms"), true)));
      const result = await playEight([page, ...guests], origin, origin + "/command");
      expect(result).toMatchObject({ seats: 8, bots: 0, approvals: 24, passes: 11, teams: 3, guesses: 1 });
      for (const guest of checks) {
        expect(guest.calls).toEqual(["/signup"]);
        expect(guest.failures).toEqual([]);
      }
      writeFileSync(info.outputPath("match.json"), JSON.stringify(result, null, 2) + "\n");
    } finally {
      await Promise.all(guests.map(guest => guest.close()));
    }
  } else {
    await page.getByTestId("create-room").click();
    await page.getByTestId("player-name").fill("Rowan");
    await page.getByTestId("confirm-name").click();
    await expect(page.getByTestId("edit-name")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Host controls" })).toBeVisible();
    await page.getByTestId("leave-room").click();
    await expect(page.getByTestId("create-room")).toBeVisible();
  }
  expect(state.created).toBe(true);
  await page.goto(origin + "/sms-preview");
  await expect(page).toHaveURL(origin + "/");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByTestId("google-sign-in")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Sign in by text" })).toBeVisible();
  expect(calls).toEqual(["/otp", "/verify", "/verify", "/logout"]);
  expect(failures).toEqual([]);
});

test("SMS retries need fresh consent, keep a cooldown and discard stale codes", async ({ page }, info) => {
  await page.clock.install();
  const { mobile, consent, send, code, calls, failures } = await setup(page, info);
  await mobile.fill("2025550136");
  await consent.check();
  await mobile.fill(phone);
  await expect(consent).not.toBeChecked();
  await consent.check();
  await page.locator("#request-code").evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await code.fill("000000");
  await page.getByRole("button", { name: /Change number/ }).click();
  await expect(consent).not.toBeChecked();
  await expect(send).toBeDisabled();
  await page.reload();
  await expect(mobile).toHaveValue("");
  await expect(send).toBeDisabled();
  await page.clock.fastForward(61_000);
  await expect(send).toBeEnabled();
  await mobile.fill(phone);
  await send.click();
  expect(calls).toEqual(["/otp"]);
  await consent.check();
  await send.click();
  await expect(code).toBeFocused();
  await expect(code).toHaveValue("");
  expect(calls).toEqual(["/otp", "/otp"]);
  expect(failures).toEqual([]);
});

test("SMS provider failures do not expose details or silently retry", async ({ page }, info) => {
  const { mobile, consent, send, alert, state, calls, failures } = await setup(page, info);
  await mobile.fill(phone);
  state.reject = 400;
  await consent.check();
  await send.click();
  await expect(alert).toContainText("couldn’t send");
  await expect(alert).not.toContainText("private detail");
  await expect(consent).not.toBeChecked();
  state.reject = 429;
  await consent.check();
  await send.click();
  await expect(alert).toContainText("Too many attempts");
  await expect(send).toBeDisabled();
  await expect(consent).not.toBeChecked();
  expect(calls).toEqual(["/otp", "/otp"]);
  expect(failures).toEqual([]);
});

test("SMS verification respects throttling even when tab storage is unavailable", async ({ page }, info) => {
  await page.addInitScript(() => Object.defineProperty(window, "sessionStorage", {
    get() { throw new DOMException("Blocked", "SecurityError"); },
  }));
  await page.clock.install();
  const { mobile, consent, send, code, verify, alert, state, calls, failures } = await setup(page, info);
  await mobile.fill(phone);
  await consent.check();
  await send.click();
  await code.fill("000000");
  state.reject = 429;
  await verify.click();
  await expect(alert).toContainText("Too many attempts");
  await expect(code).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Try again in/ })).toBeDisabled();
  await page.clock.fastForward(61_000);
  await expect(verify).toBeEnabled();
  await expect(code).toHaveValue("");
  expect(calls).toEqual(["/otp", "/verify"]);
  expect(failures).toEqual([]);
});

test("an existing guest seat cannot be replaced on the SMS page", async ({ page }, info) => {
  const { calls, failures } = await setup(page, info);
  // Restore before Auth initializes. Its redirect may replace the SMS page before load.
  await page.addInitScript(() => {
    if (location.pathname === "/sms-preview") localStorage.setItem("sb-auth-auth-token", JSON.stringify({
      access_token: "guest-session", refresh_token: "guest-refresh", token_type: "bearer",
      expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: "guest", is_anonymous: true },
    }));
  });
  await page.evaluate(() => location.reload());
  await expect(page).toHaveURL(origin + "/");
  await expect(page.getByTestId("invitation-code")).toBeVisible();
  await expect(page.getByTestId("player-name")).toHaveCount(0);
  await expect(page.getByTestId("create-room")).toHaveCount(0);
  expect(calls).toEqual([]);
  expect(failures).toEqual([]);
});

test("SMS sign-in stops before Auth if consent cannot be recorded", async ({ page }, info) => {
  const { mobile, consent, send, alert, state, calls, failures } = await setup(page, info);
  state.failConsent = true;
  await mobile.fill(phone);
  await consent.check();
  await send.click();
  await expect(alert).toBeVisible();
  await expect(consent).not.toBeChecked();
  expect(calls).toEqual([]);
  expect(failures).toEqual([]);
});

test("hosted SMS test records only the fixture, never verifies or signs in", async ({ page }, info) => {
  const out = info.outputPath("paused");
  execFileSync("bun", [...build.slice(0, -2), "--outDir", out], { env, stdio: "pipe" });
  let reply = "send";
  const receipts: string[] = [];
  const unexpected: string[] = [];
  await page.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin && req.method() === "GET") {
      if (url.pathname === "/sms-preview") return route.fulfill({ path: join(out, "sms-preview.html") });
      if (/^\/assets\/[\w.-]+$/.test(url.pathname)) return route.fulfill({ path: join(out, url.pathname) });
    }
    if (req.url() === origin + "/sms/consent" && req.method() === "POST") {
      const body = req.postDataJSON();
      expect(body).toEqual({ requestId: expect.any(String), accepted: true,
        disclosureVersion: "gambit-sms-2026-12-17-v1", phone: "+12025550136" });
      receipts.push(body.requestId);
      return route.fulfill({ json: { requestId: body.requestId, delivery: reply } });
    }
    unexpected.push(req.method() + " " + url.pathname);
    return route.abort();
  });
  await page.goto(origin + "/sms-preview?send=true");
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content",
    /connect-src https:\/\/gambit\.invalid\/sms\/consent; form-action 'none'/);
  await expect(page.getByLabel("US mobile number")).not.toBeEditable();
  const wording = await page.locator(".sms-consent span").innerText();
  const ledger = readFileSync("supabase/migrations/20261217212000_gambit_sms_consent.sql", "utf8");
  expect(ledger).toContain("wording constant text := '" + wording + "'");
  const consent = page.getByRole("checkbox");
  const submit = page.getByRole("button", { name: "Try sending a code" });
  await submit.click();
  expect(receipts).toHaveLength(0);
  await consent.check();
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("couldn’t confirm");
  await expect(consent).not.toBeChecked();
  reply = "paused";
  await consent.check();
  await submit.click();
  await expect(page.getByRole("status")).toContainText("No code was sent or queued");
  await expect(page.getByLabel("Six-digit code")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Verify and sign in" })).toBeDisabled();
  expect(new Set(receipts).size).toBe(2);
  expect(unexpected).toEqual([]);
});

test("live SMS bundle only requests via the consent API and verifies with the approved Auth origin", async ({page},info)=>{
  const out = info.outputPath("active");
  const api = "https://5noyomm0v4.execute-api.us-west-2.amazonaws.com";
  const provider = "https://uhirywrobyjwnwcivocm.supabase.co";
  const args = [...build.slice(0,-2),"--outDir",out];
  expect(()=>execFileSync("bun", args, {env:{...env,GAMBIT_SMS_DELIVERY:"enabled"},stdio:"pipe"})).toThrow(/approved Gambit/);
  execFileSync("bun",args,{env:{...env,GAMBIT_SMS_DELIVERY:"enabled",VITE_SUPABASE_URL:provider,VITE_API_URL:api},stdio:"pipe"});
  const unexpected:string[]=[], calls:string[]=[];
  const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"POST,OPTIONS",
    "access-control-allow-headers":"authorization,content-type,x-client-info,apikey,x-supabase-api-version"};
  const phone="+12025552222";
  // Intercept ALL traffic before opening the page. Neither a phone nor a real key leaves this browser.
  await page.route("**/*",async route=>{
    const r=route.request(),u=new URL(r.url());
    if (u.origin===origin && r.method()==="GET") {
      if (u.pathname==="/sms-preview") return route.fulfill({path:join(out,"sms-preview.html")});
      if (u.pathname==="/") return route.fulfill({contentType:"text/html",body:"Verified"});
      if (/^\/assets\/[\w.-]+$/.test(u.pathname)) return route.fulfill({path:join(out,u.pathname)});
    }
    if (r.method()==="OPTIONS") return route.fulfill({headers});
    if (r.url()===api+"/sms/consent" && r.method()==="POST") {
      const body=r.postDataJSON();
      expect(body).toEqual({requestId:expect.any(String),accepted:true,phone,disclosureVersion:"gambit-sms-2026-12-18-v2"});
      calls.push("request");
      return route.fulfill({headers,json:{requestId:body.requestId,delivery:"requested"}});
    }
    if (u.origin===provider && u.pathname==="/auth/v1/verify" && r.method()==="POST") {
      expect(r.postDataJSON()).toMatchObject({phone,token:valid,type:"sms"});
      calls.push("verify");
      return route.fulfill({headers,json:{access_token:"fixture-host",refresh_token:"fixture-refresh",
        expires_in:3600,token_type:"bearer",user:{id:randomUUID(),phone:phone.slice(1),is_anonymous:false}}});
    }
    unexpected.push(r.method()+" "+u.pathname);
    return route.abort();
  });
  await page.goto(origin+"/sms-preview");
  await page.locator("#mobile").fill(phone);
  const send=page.getByRole("button",{name:"Send code"});
  await send.click();
  expect(calls).toEqual([]);
  await page.getByRole("checkbox").check();
  await send.click();
  await page.locator("#otp").fill(valid);
  await page.getByRole("button",{name:"Verify and sign in"}).click();
  await expect(page).toHaveURL(origin+"/");
  expect(calls).toEqual(["request","verify"]);
  expect(unexpected).toEqual([]);
});
