// This opt-in run creates seven anonymous identities and one real game.
// No trace, stored session, screenshot, room code, private role or raw error output.
import { chromium, type Page } from "@playwright/test";
import { playEight } from "./eight";
import { hostedTarget } from "./hosted-config";

const target = hostedTarget(process.env);
const { origin, project, api, revision, sms } = target;
if (!origin || target.environment !== "production" || process.argv[2] !== "--production") {
  throw Error("An explicit production target and --production are required");
}
const response = await fetch(origin + "/version.json", { redirect: "error", cache: "no-store" });
const manifest = await response.json();
if (!response.ok || Object.entries(target).some(([key, value]) => manifest?.[key] !== value)) {
  throw Error("Production release, environment, endpoints or SMS settings do not match");
}

const endpoint = api + "/command";
const statuses = new Map<number, number>();
const guests = new Set<number>();
let changes = 0, browserErrors = 0;
function audit(page: Page, index: number) {
  page.on("pageerror", () => browserErrors++);
  page.on("response", r => {
    if (r.request().method() !== "POST") return;
    if (r.url() === endpoint) statuses.set(r.status(), (statuses.get(r.status()) ?? 0) + 1);
    if (index && r.ok() && r.url().split("?")[0] === project + "/auth/v1/signup") guests.add(index);
  });
  page.on("websocket", socket => {
    if (!socket.url().startsWith(project.replace("https:", "wss:") + "/realtime/")) return;
    socket.on("framereceived", ({payload}) => {
      const frame = payload.toString();
      if (frame.includes("postgres_changes") && frame.includes("preview_revisions") &&
          /"(INSERT|UPDATE)"/.test(frame)) changes++;
    });
  });
}
const counters = () => ({ guests: guests.size, changes, statuses: Object.fromEntries(statuses), browserErrors });

const browser = await chromium.launch({ channel: "chrome", headless: false });
let stage = "Google sign-in";
try {
  const host = await browser.newPage();
  audit(host, 0);
  await host.goto(origin);
  await host.getByTestId("google-sign-in").waitFor();
  console.log("Use Google in the new Chrome window. Leave it on Create room.");
  const timeout = 900_000;
  await Promise.all([
    host.waitForRequest(req => {
      const u = new URL(req.url());
      return u.origin === project && u.pathname === "/auth/v1/authorize" &&
        u.searchParams.get("provider") === "google" && u.searchParams.get("redirect_to") === origin + "/";
    }, {timeout}),
    host.waitForResponse(r => {
      const u = new URL(r.url());
      return u.origin === project && u.pathname === "/auth/v1/token" && r.request().method() === "POST" &&
        u.searchParams.get("grant_type") === "pkce" && r.ok();
    }, {timeout}),
    host.getByTestId("create-room").waitFor({timeout}),
    host.getByTestId("google-sign-in").click(),
  ]);
  stage = "restoring the Google session";
  await host.reload();
  await host.getByTestId("create-room").waitFor();
  console.log("Google sign-in and reload passed. Starting one eight-player game.");
  stage = "eight-player game";
  const pages = [host];
  for (let i = 1; i < 8; i++) {
    const guest = await browser.newPage({viewport: {width: 390, height: 844}});
    audit(guest, i);
    pages.push(guest);
  }
  const {matchHash: _private, ...result} = await playEight(pages, origin, endpoint, "court", true);
  stage = "guest, Realtime and browser checks";
  if (guests.size !== 7 || !changes || browserErrors) throw Error();
  console.log(JSON.stringify({release: revision, sms, googlePkce: true, restored: true, startReplay: true,
    ...result, ...counters()}));
} catch (error) {
  const safe = error instanceof Error && /^(Seat \d failed [a-z]+ with HTTP \d{3}|Timed out waiting for [a-z ]+)$/i.test(error.message)
    ? " " + error.message : "";
  console.error("Check failed during " + stage + "." + safe, counters());
  process.exitCode = 1;
} finally {
  await browser.close();
}
