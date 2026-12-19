// Intentional, opt-in AWS test only. Use a fresh Chrome context. No tracing,
// browser state export, raw response bodies, private roles or room codes in logs.
import { chromium, type Page } from "@playwright/test";
import { playEight } from "./eight";
import { disrupt } from "./disrupt";

const origin = "https://preview-d7cp--gambit-preview.amplify.app";
const endpoint = "https://3hi60jiv99.execute-api.us-west-2.amazonaws.com/command";
const project = "https://uhirywrobyjwnwcivocm.supabase.co";
const revision = process.env.GAMBIT_RELEASE;
if (process.argv[2] !== "--sandbox" || !revision || !/^[a-f0-9]{40}$/.test(revision)) {
  throw Error("Supply GAMBIT_RELEASE and --sandbox to run two real preview games");
}
const manifest = await (await fetch(origin + "/version.json", {redirect: "error", cache: "no-store"})).json();
if (manifest.revision !== revision || manifest.environment !== "preview" || manifest.sms !== "enabled") {
  throw Error("Unexpected preview release or sign-in configuration");
}
const browser = await chromium.launch({ channel: "chrome", headless: false });
let stage = "Google sign-in";
const statuses = new Map<number, number>();
let changes = 0, browserErrors = 0;
function audit(page: Page) {
  page.on("pageerror", () => browserErrors++);
  page.on("response", r => {
    if (r.url() === endpoint && r.request().method() === "POST") {
      statuses.set(r.status(), (statuses.get(r.status()) ?? 0) + 1);
    }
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
try {
  const host = await browser.newPage();
  await host.goto(origin);
  const google = host.waitForRequest(req => {
    const u = new URL(req.url());
    return u.origin === project && u.pathname === "/auth/v1/authorize" &&
      u.searchParams.get("provider") === "google";
  }, { timeout: 900_000 });
  console.log("Sign in with Google in the new preview window. Leave it on Create room.");
  await Promise.all([google, host.getByTestId("create-room").waitFor({ timeout: 900_000 })]);
  stage = "eight-player game";
  const pages = [host];
  for (let i = 1; i < 8; i++) {
    pages.push(await browser.newPage({viewport: {width: 390, height: 844}}));
  }
  pages.forEach(audit);
  console.log("Running the eight-player game");
  const result = await playEight(pages, origin, endpoint, "court", true);
  const {matchHash: _private, ...summary} = result;
  console.log(JSON.stringify({release: revision, ...summary, startReplay: true, changes}));
  stage = "recovery and deadlines";
  const recovery = await disrupt(pages, origin, endpoint);
  console.log(JSON.stringify({recovery, changes, statuses: Object.fromEntries(statuses), browserErrors}));
  stage = "Realtime and browser checks";
  if (!changes || browserErrors) throw Error();
} catch (error) {
  // Playwright exceptions can include URLs, the room code, and network headers.
  const safe = error instanceof Error && /^(Seat \d failed [a-z]+ with HTTP \d{3}|Timed out waiting for [a-z ]+)$/i.test(error.message)
    ? " " + error.message : "";
  console.error("Check failed during " + stage + "." + safe, {changes, statuses: Object.fromEntries(statuses), browserErrors});
  process.exitCode = 1;
} finally {
  await browser.close();
}
