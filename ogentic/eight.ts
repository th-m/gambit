import { createHash } from "node:crypto";
import type { Locator, Page, Response } from "@playwright/test";
import type { GameAction, Theme, View } from "../preview/game";

const names = ["Adler", "Brook", "Coral", "Delta", "Elm", "Fjord", "Gold", "Heather"];
export const themeNames = {
  court: "The Velvet Court", orbit: "Dead Air", bay: "Bramble Bay", spy: "Secret Agents",
} satisfies Record<Theme, string>;

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

// Radios cover their own pictures, so a pointer or a keyboard can check them.
export const chooseSetup = (page: Page, id: string) => page.locator(`[name="setup"][value="${id}"]`).check();
export const chooseSize = (page: Page, seats: number) => page.getByRole("radio", { name: `${seats} players`, exact: true }).check();
export async function openRules(page: Page) {
  const rules = page.getByTestId("rules-and-timers");
  if (await rules.getAttribute("open") === null) await rules.locator("> summary").click();
}

export async function chooseTheme(page: Page, theme: Theme) {
  const radio = page.locator(`[name="theme"][value="${theme}"]`);
  await radio.waitFor({ state: "attached" });
  const label = page.locator("label").filter({ has: radio });
  if (!(await radio.isChecked())) {
    await ((await label.count()) ? label : radio).click();
  }
  check(await radio.isChecked(), "Theme picker did not select the requested world");
}

export async function checkPrivateCard(page: Page, role: string) {
  const toggle = page.locator(".role-card summary");
  const detail = page.locator(".role-detail");
  await toggle.waitFor();
  check(!await detail.isVisible(), "Role visible before reveal");
  await toggle.click();
  await detail.waitFor();
  check((await detail.locator("h2").textContent())?.trim() === role, "Incorrect personal role");
  await toggle.click();
  await detail.waitFor({ state: "hidden" });
  check(!await page.locator(".role-hints").isVisible(), "Private hints remained open");
}

// Each page must have its own context. Only the host needs an existing session
// on the hosted preview. Keep all credentials and private roles inside the test.
export async function playEight(pages: Page[], origin: string, endpoint: string, theme: Theme = "court", replayStart = false) {
  check(pages.length === 8 && new Set(pages.map(p => p.context())).size === 8, "Need eight isolated browsers");
  const local = new URL(origin).protocol === "http:";
  const host = pages[0];
  const latest = new Map<number, View>();
  const roles = new Map<number, string>();
  const disguises = new Map<number, number>();
  let fault = "";
  let code = "";
  let retries = 0;

  // Check every player projection, including unsolicited Realtime refreshes.
  function observe(seat: number, v: View) {
    const waiting = seat === 7 && v.phase === "lobby" && v.me === -1;
    if ((code && v.code !== code) || (waiting
        ? v.players.length !== 0 || v.waiters?.length !== 1 || v.waiters[0].member !== v.meMember
        : v.me !== seat || !v.players[seat] || (v.players[seat].confirmed !== false && v.players[seat].name !== names[seat]))) {
      fault = "Wrong room or seat";
      return;
    }
    if (v.phase !== "finished" && v.players.some((p, i) => i !== seat && ("role" in p || "team" in p))) {
      fault = "A player received someone else's private role";
    }
    // Host lobby reads issued before Save can arrive late. Guests join only after Save.
    if ((seat !== 0 || v.phase !== "lobby") && v.theme !== theme) fault = "Room theme changed";
    if (new Set(v.players.map(p => p.disguise)).size !== v.players.length) fault = "Duplicate disguise";
    for (const [i, p] of v.players.entries()) {
      if (!Number.isInteger(p.disguise) || p.disguise < 1 || p.disguise > 10 ||
          (disguises.has(i) && disguises.get(i) !== p.disguise)) fault = "Missing or unstable disguise";
      disguises.set(i, p.disguise);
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
    if (type === "start" && replayStart) {
      // Send the exact same command again. All eight seats must still be
      // waiting for the same ballot. Do not persist the authenticated request.
      const retry = await host.request.fetch(response.request(), { maxRedirects: 0 });
      check(retry.ok(), "Start retry failed");
      const replay: View = await retry.json();
      check(replay.revision === view.revision && replay.phase === "leader" &&
        replay.deadline === view.deadline, "Start retry changed the ballot");
      observe(seat, replay);
      await retry.dispose();
    }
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
  code = (await move(0, "create", host.getByTestId("create-room"))).code;
  check(/^[A-HJ-NP-Z2-9]{6}$/.test(code) && await host.getByTestId("room-code").innerText() === code,
    "Host must see the issued short code");
  await host.getByTestId("player-name").fill(names[0]);
  await move(0, "confirm", host.getByTestId("confirm-name"));
  await openRules(host);
  await host.getByTestId("timer-vote").fill("120");
  await host.getByTestId("timer-action").fill("120");
  await host.getByTestId("timer-team").fill("120");
  await chooseSize(host, 8);
  await host.getByLabel("Assassin mode").selectOption("final");
  await chooseTheme(host, theme);
  const saved = await move(0, "settings", button(host, "Save settings"));
  check(saved.theme === theme && saved.timers?.vote === 120, "Settings were not saved");
  const sync = async (seat: number, revision: number) => {
    await pages[seat].evaluate(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => (latest.get(seat)?.revision ?? -1) >= revision, "lobby update");
  };

  for (let i = 1; i < pages.length; i++) {
    const guest = pages[i];
    if (i === 1 || i === 7) {
      await sync(0, latest.get(i - 1)!.revision);
      await host.getByTestId("reserve-name").fill(names[i]);
      const reserved = await move(0, "reserve", host.getByTestId("reserve-seat"));
      check(!reserved.canStart, "Reservation did not block start");
    }
    await guest.getByTestId("invitation-code").fill(code.toLowerCase());
    if (!local) await guest.getByTestId("continue-room").click();
    const joined = await move(i, "join", guest.getByTestId("join-room"));
    check(!joined.canStart && joined.meMember != null, "Join skipped name confirmation");
    if (i === 1 || i === 7) {
      let assigned: View;
      if (i === 1) {
        await move(i, "request", guest.getByTestId("request-seat"));
        await sync(0, latest.get(i)!.revision);
        assigned = await move(0, "approve", host.getByTestId("approve-claim"));
      } else {
        check(joined.me === -1, "Full table did not limit the claimant's view");
        await sync(0, joined.revision);
        await host.getByTestId("assign-player").selectOption(String(joined.meMember));
        assigned = await move(0, "assign", host.getByTestId("assign-seat"));
      }
      check(!assigned.canStart && assigned.players[i].member === joined.meMember, "Incorrect assignment");
      await sync(i, assigned.revision);
      await guest.getByTestId("player-name").waitFor();
      check(await guest.getByTestId("player-name").inputValue() === names[i], "Missing host suggestion");
    } else {
      await guest.getByTestId("player-name").fill(names[i]);
    }
    await move(i, "confirm", guest.getByTestId("confirm-name"));
    await guest.getByText("The host is choosing the game.").waitFor();
    check(!(await guest.getByTestId("start-game").count()), "Guest received host controls");
    check(!(await guest.locator('[name="theme"]').count()), "Guest received a theme picker");
  }
  await sync(0, latest.get(7)!.revision);
  check(latest.get(0)!.canStart, "All names confirmed but table is blocked");
  await host.locator(".seat-total").filter({ hasText: "8/8" }).waitFor();
  await move(0, "start", host.getByTestId("start-game"));
  await waitFor(() => roles.size === 8, "eight private roles");
  await Promise.all(pages.map(async (page, seat) => {
    await button(page, "Approve leader").waitFor();
    await page.locator(`[data-theme="${theme}"] .seat-self`).waitFor();
    await checkPrivateCard(page, roles.get(seat)!);
  }));
  await pages[7].goto(origin, { waitUntil: "domcontentloaded" });
  await button(pages[7], "Approve leader").waitFor();
  check((await pages[7].locator(".seat-self").innerText()).includes(names[7]), "Guest did not resume their seat");
  check(!await pages[7].locator(".role-detail").isVisible(), "Private role opened on reconnect");

  // Only use moves currently offered to this seat. The hosted durable workflow
  // may publish a separate revision between the last ballot and the next phase.
  const revision = () => Math.max(...Array.from(latest.values(), v => v.revision));
  const next = () => Array.from(latest.values()).find(v => v.revision === revision() && v.actions.length);
  const done = () => Array.from(latest.values()).every(v => v.phase === "finished");
  let approvals = 0, passes = 0, teams = 0, guesses = 0;
  for (let step = 0; !done() && step < 70; step++) {
    // The loopback app has polling only. Use its normal focus refresh to avoid
    // waiting an entire polling interval for every individual vote in CI.
    if (local || new URL(origin).hostname.endsWith(".invalid")) await Promise.all(pages.map(page => page.evaluate(() => window.dispatchEvent(new Event("focus")))));
    await waitFor(() => done() || !!next(), "a legal move or the final reveal");
    const actor = next();
    if (!actor) break;
    const { me, actions, phase, missionSize } = actor;
    const page = pages[me];
    if (actions.includes("skip")) {
      await move(me, "skip", button(page, "Skip ability"));
    } else if (actions.includes("vote") && phase === "leader") {
      // Wait until all eight browsers see this ballot, then cast their votes together.
      await waitFor(() => pages.every((_, i) => {
        const v = latest.get(i);
        return v?.phase === "leader" && v.revision === actor.revision && v.actions.includes("vote");
      }), "the same leader ballot on every device");
      await Promise.all(pages.map((p, i) => move(i, "vote", button(p, "Approve leader"))));
      approvals += pages.length;
    } else if (actions.includes("vote")) {
      await move(me, "vote", button(page, "Pass mission"));
      passes++;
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
    check(v.theme === theme && v.winner === result.winner && v.reason === result.reason && v.revision === result.revision &&
      v.good === result.good && v.evil === result.evil && v.players.every((p, i) => p.role === roles.get(i) &&
        p.disguise === disguises.get(i) && p.team === result.players[i].team && p.alive === result.players[i].alive),
        "Players disagree on the reveal");
    await page.getByRole("heading", { name: "Game complete" }).waitFor();
    const heading = result.winner === "good" ? "Good prevails" : "Evil prevails";
    check(await page.locator(".phase-finished h1").isVisible() && await page.locator(".phase-finished h1").textContent() === heading, "Incorrect winner displayed");
    const notes = await page.locator(".seat-list .seat-note").allTextContents();
    check(v.players.every((p, i) => notes[i]?.includes(p.role!)), "Incomplete final role display");
  }));
  check(!fault, fault);
  return { theme, seats: roles.size, bots: 0, approvals, passes, teams, guesses, retries, winner: result.winner,
    revision: result.revision, matchHash: createHash("sha256").update(code).digest("hex") };
}
