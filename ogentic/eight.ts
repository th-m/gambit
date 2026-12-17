import { createHash } from "node:crypto";
import type { Locator, Page, Response } from "@playwright/test";
import type { GameAction, View } from "../preview/game";

const names = ["Adler", "Brook", "Coral", "Delta", "Elm", "Fjord", "Gold", "Heather"];

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

// Each page must have its own context. Only the host needs an existing session
// on the hosted preview. Keep all credentials and private roles inside the test.
export async function playEight(pages: Page[], origin: string, endpoint: string) {
  check(pages.length === 8 && new Set(pages.map(p => p.context())).size === 8, "Need eight isolated browsers");
  const local = new URL(origin).protocol === "http:";
  const host = pages[0];
  const latest = new Map<number, View>();
  const roles = new Map<number, string>();
  let fault = "";
  let code = "";
  let retries = 0;

  // Check every player projection, including unsolicited Realtime refreshes.
  function observe(seat: number, v: View) {
    if ((code && v.code !== code) || v.me !== seat || v.players[seat]?.name !== names[seat]) {
      fault = "Wrong room or seat";
      return;
    }
    if (v.phase !== "finished" && v.players.some((p, i) => i !== seat && ("role" in p || "team" in p))) {
      fault = "A player received someone else's private role";
    }
    if (v.phase !== "lobby") {
      const own = v.players[seat];
      if (!own.role || !own.team || (roles.has(seat) && roles.get(seat) !== own.role)) {
        fault = "Missing or unstable personal role";
      } else if (v.phase !== "finished") {
        roles.set(seat, own.role);
      }
      if (v.size !== 8 || v.mode !== "final" || v.players.length !== 8 ||
          v.players.some((p, i) => p.bot || p.name !== names[i])) fault = "Unexpected roster or settings";
    }
    if (v.revision >= (latest.get(seat)?.revision ?? -1)) latest.set(seat, v);
  }

  function action(r: Response): GameAction["type"] | undefined {
    if (r.url() === endpoint && r.request().method() === "POST") return r.request().postDataJSON()?.type;
  }

  async function waitFor(condition: () => boolean, stage: string) {
    const deadline = Date.now() + 45_000;
    while (!condition()) {
      check(!fault, fault);
      check(Date.now() < deadline, "Timed out waiting for " + stage);
      await new Promise(resolve => setTimeout(resolve, 70));
    }
    check(!fault, fault);
  }

  async function move(seat: number, type: GameAction["type"], control: Locator) {
    const [response] = await Promise.all([
      pages[seat].waitForResponse(r => action(r) === type && r.status() !== 503),
      control.click(),
    ]);
    check(response.ok(), "Seat " + seat + " failed " + type + " with HTTP " + response.status());
    const view: View = await response.json();
    observe(seat, view);
    check(!fault, fault);
    return view;
  }

  await Promise.all(pages.map(async (page, seat) => {
    page.setDefaultTimeout(45_000);
    page.on("pageerror", () => { fault = "Browser error"; });
    page.on("response", async response => {
      const type = action(response);
      if (type && response.status() === 503) retries++;
      if (type !== "view" || !response.ok()) return;
      // Leaving the lobby or reloading can cancel a read after its headers arrive.
      const view: View | undefined = await response.json().catch(() => undefined);
      if (view) observe(seat, view);
    });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
  }));
  await host.getByTestId("player-name").fill(names[0]);
  code = (await move(0, "create", host.getByTestId("create-room"))).code;
  check(/^[A-HJ-NP-Z2-9]{6}$/.test(code) && await host.getByTestId("room-code").innerText() === code,
    "Host must see the issued short code");
  await host.getByLabel("Table size").selectOption("8");
  await host.getByLabel("Assassin mode").selectOption("final");
  await move(0, "settings", button(host, "Save settings"));

  for (let i = 1; i < pages.length; i++) {
    const guest = pages[i];
    await guest.getByTestId("invitation-code").fill(code.toLowerCase());
    if (!local) await guest.getByTestId("continue-room").click();
    await guest.getByTestId("player-name").fill(names[i]);
    await move(i, "join", guest.getByTestId("join-room"));
    await guest.getByRole("heading", { name: "Waiting for the host" }).waitFor();
    check(!(await guest.getByTestId("start-game").count()), "Guest received host controls");
  }
  await host.locator(".seat-total").filter({ hasText: "8/8" }).waitFor();
  await move(0, "start", host.getByTestId("start-game"));
  await waitFor(() => roles.size === 8, "eight private roles");
  await Promise.all(pages.map(async page => {
    await button(page, "Approve leader").waitFor();
    check(!await page.locator(".role-detail").isVisible(), "Role visible before reveal");
  }));
  await pages[7].reload({ waitUntil: "domcontentloaded" });
  await button(pages[7], "Approve leader").waitFor();
  check((await pages[7].locator(".seat-self").innerText()).includes(names[7]), "Guest did not resume their seat");

  // Only use moves currently offered to this seat. The hosted durable workflow
  // may publish a separate revision between the last ballot and the next phase.
  const revision = () => Math.max(...Array.from(latest.values(), v => v.revision));
  const next = () => Array.from(latest.values()).find(v => v.revision === revision() && v.actions.length);
  const done = () => Array.from(latest.values()).every(v => v.phase === "finished");
  let approvals = 0, passes = 0, teams = 0, guesses = 0;
  for (let step = 0; !done() && step < 70; step++) {
    // The loopback app has polling only. Use its normal focus refresh to avoid
    // waiting an entire polling interval for every individual vote in CI.
    if (local) await Promise.all(pages.map(page => page.evaluate(() => window.dispatchEvent(new Event("focus")))));
    await waitFor(() => done() || !!next(), "a legal move or the final reveal");
    const actor = next();
    if (!actor) break;
    const { me, actions, phase, missionSize } = actor;
    const page = pages[me];
    if (actions.includes("skip")) {
      await move(me, "skip", button(page, "Skip ability"));
    } else if (actions.includes("vote")) {
      await move(me, "vote", button(page, phase === "leader" ? "Approve leader" : "Pass mission"));
      if (phase === "leader") approvals++;
      else passes++;
    } else if (actions.includes("team")) {
      const start = [0, 3, 7][teams];
      check(missionSize === [3, 4, 4][teams], "Unexpected eight-player mission size");
      for (let i = 0; i < missionSize; i++) await page.locator(".team-option").nth((start + i) % 8).click();
      await move(me, "team", button(page, "Send team"));
      teams++;
    } else if (actions.includes("guess")) {
      await page.getByLabel("Target").selectOption({ index: 1 });
      await move(me, "guess", button(page, "Confirm guess"));
      guesses++;
    } else throw new Error("Unsupported move");
  }

  const result = latest.get(0)!;
  check(done() && approvals === 24 && passes === 11 && teams === 3 && guesses === 1, "Incomplete game");
  check(result.good === 3 && result.evil === 0 && result.reason && ["good", "evil"].includes(result.winner ?? ""),
    "Missing final outcome");
  check(result.players.filter(p => p.team === "good").length === 5 &&
    result.players.filter(p => p.team === "evil").length === 3, "Unexpected team distribution");
  await Promise.all(pages.map(async (page, seat) => {
    const v = latest.get(seat)!;
    check(v.winner === result.winner && v.reason === result.reason && v.revision === result.revision &&
      v.good === result.good && v.evil === result.evil && v.players.every((p, i) => p.role === roles.get(i) &&
        p.team === result.players[i].team && p.alive === result.players[i].alive), "Players disagree on the reveal");
    await page.getByRole("heading", { name: "Game complete" }).waitFor();
    const heading = result.winner === "good" ? "Good prevails" : "Evil prevails";
    check(await page.locator(".phase-finished h1").innerText() === heading, "Incorrect winner displayed");
  }));
  check(!fault, fault);
  return { seats: roles.size, bots: 0, approvals, passes, teams, guesses, retries, winner: result.winner,
    revision: result.revision, matchHash: createHash("sha256").update(code).digest("hex") };
}
