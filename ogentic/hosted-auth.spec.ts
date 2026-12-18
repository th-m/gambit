import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";

// Exercise the real SPA and Supabase client with a simulated provider.
// The local game server bypasses sign-in, so build a separate hosted bundle
// and keep every request inside this test, including OAuth and logout.
test("hosted Google sign-in exchanges PKCE, survives reload and signs out", async ({ page }, info) => {
  const origin = "https://gambit.invalid";
  const auth = "https://auth.gambit.invalid";
  const out = info.outputPath("hosted");
  execFileSync("bun", ["--bun", "vite", "build", "--config", "preview/vite.config.ts", "--outDir", out], {
    env: {
      ...process.env, VITE_LOCAL_GAME: "false", VITE_API_URL: origin,
      VITE_SUPABASE_URL: auth, VITE_SUPABASE_ANON_KEY: "test-only-public-key",
    },
    stdio: "pipe",
  });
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
