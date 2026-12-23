import type { Page } from "@playwright/test";
import { setTimeout as sleep } from "node:timers/promises";
import { chooseSize, openRules } from "./eight";
import type { GameAction, Membership, View } from "../preview/game";

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

// Reuse the same eight browser contexts as playEight. Inspect only application
// responses. Keep room codes, identities, contact details and roles out of reports.
export async function disrupt(pages: Page[], origin: string, endpoint: string) {
  check(pages.length === 8 && new Set(pages.map(p => p.context())).size === 8, "Need eight isolated players");
  const [host, guest] = pages;
  const root = new URL("/", origin).href;
  const voteSeconds = 15;

  async function response(page: Page, type: GameAction["type"] | "active", run: () => Promise<unknown>) {
    const [reply] = await Promise.all([
      page.waitForResponse(r => r.url() === endpoint && r.request().method() === "POST" &&
        r.request().postDataJSON()?.type === type && r.status() !== 503),
      run(),
    ]);
    return reply;
  }

  async function move(page: Page, type: GameAction["type"], run: () => Promise<unknown>): Promise<View> {
    const reply = await response(page, type, run);
    check(reply.ok(), type + " failed with HTTP " + reply.status());
    return reply.json();
  }

  const click = (page: Page, id: string) => () => page.getByTestId(id).click();
  const navigate = (page: Page) => page.goto(root, { waitUntil: "domcontentloaded" });
  async function home(page: Page): Promise<Membership> {
    const reply = await response(page, "active", () => navigate(page));
    check(reply.ok(), "Could not verify current membership");
    return reply.json();
  }

  const refresh = (page: Page) => move(page, "view", () =>
    page.evaluate(() => window.dispatchEvent(new Event("focus"))));

  async function confirm(page: Page, seat: number) {
    await page.getByTestId("player-name").fill("Friend " + (seat + 1));
    const current = await move(page, "confirm", click(page, "confirm-name"));
    check(current.me === seat && current.players[seat]?.confirmed, "Unexpected confirmed seat");
  }

  // The durable workflow may publish a new revision while the leave prompt
  // is open. Retry only explicit conflicts after a fresh authorized read.
  async function leave(page: Page) {
    for (let tries = 0; tries < 4; tries++) {
      const view = await refresh(page);
      check(view.code === code, "Wrong room on exit");
      if (view.phase === "finished") return;
      const lobby = view.phase === "lobby";
      if (!lobby && !await page.getByTestId("confirm-leave").isVisible()) {
        await click(page, "leave-game")();
      }
      const reply = await response(page, "leave", click(page, lobby ? "leave-room" : "confirm-leave"));
      if (reply.status() === 409) continue;
      check(reply.ok(), "Leave failed with HTTP " + reply.status());
      await page.getByTestId("invitation-code").waitFor();
      return;
    }
    throw new Error("Could not leave after refreshed revisions");
  }

  const initial = await Promise.all(pages.map(home));
  check(initial.every(m => m.code === null && !m.rejoin), "First game did not release every seat");
  const { code } = await move(host, "create", click(host, "create-room"));
  check(!!code, "Missing second room");
  try {
    await confirm(host, 0);
    await chooseSize(host, 8);
    await openRules(host);
    await host.getByLabel("Assassin mode").selectOption("final");
    await host.getByTestId("timer-vote").fill(String(voteSeconds));
    const settings = await move(host, "settings", () => host.getByRole("button", { name: "Save settings" }).click());
    check(settings.size === 8 && settings.timers?.vote === voteSeconds, "Second game settings did not persist");
    for (let seat = 1; seat < 8; seat++) {
      const page = pages[seat];
      await page.getByTestId("invitation-code").fill(code);
      const joined = await move(page, "join", click(page, "join-room"));
      check(joined.code === code && joined.me === seat, "Returning player could not join");
      await confirm(page, seat);
    }
    const full = await refresh(host);
    check(full.canStart && full.players.length === 8 && full.players.every(p => p.confirmed && !p.bot),
      "Expected eight returning human players");
    for (const page of pages.slice(2).reverse()) await leave(page);
    const reduced = await refresh(host);
    check(reduced.players.length === 2 && reduced.canStart, "Lobby departures did not release seats");
    await Promise.all(pages.slice(2).map(page => page.goto("about:blank")));

    const started = await move(host, "start", click(host, "start-game"));
    const before = await refresh(guest);
    const own = before.players[1];
    check(started.players.filter(p => p.bot).length === 6 && before.me === 1 && own.role &&
      before.phase === "leader" && before.actions.includes("vote") && before.deadline === started.deadline &&
      before.deadline && before.timeoutCount === 0, "Missing opening ballot");

    // All clients are absent across the deadline. Inspect the first automatic
    // read on return, before any manual refresh or further gameplay.
    await Promise.all([host, guest].map(page => page.goto("about:blank")));
    check(pages.every(p => p.url() === "about:blank") && Date.now() < before.deadline, "Missed offline window");
    await sleep(before.deadline - Date.now() + 6_000);
    const restored = await Promise.all([host, guest].map(page => move(page, "view", () => navigate(page))));
    check(restored.every((v, i) => v.code === code && v.me === i && (v.timeoutCount ?? 0) >= 1 &&
      !v.players[i].bot && v.revision > before.revision), "Offline ballot did not resolve on the server");
    await guest.getByText(/A bot handled .* for you/).waitFor();

    await leave(guest);
    await guest.getByTestId("rejoin-game").waitFor();
    const covered = await refresh(host);
    check(covered.players[1]?.bot && covered.players[1].disguise === own.disguise,
      "Temporary bot did not inherit guest seat");
    const publicSeat = host.locator(`.seat-list [data-disguise="${own.disguise}"]`);
    await publicSeat.getByText(/Bot/).waitFor();
    const returned = await move(guest, "rejoin", click(guest, "rejoin-game"));
    const player = returned.players[1];
    check(returned.code === code && returned.me === 1 && returned.meMember === before.meMember &&
      player.name === own.name && player.role === own.role && player.disguise === own.disguise && !player.bot,
      "Reclaim changed the guest identity");
    await guest.locator(`.seat-self[data-disguise="${own.disguise}"]`).waitFor();
    check(!(await refresh(host)).players[1].bot, "Bot remained after guest reclaimed control");
    await publicSeat.getByText(/Bot/).waitFor({ state: "hidden" });

    await leave(guest);
    await leave(host);
    // The last two seats now belong to bots. Reclaim rights disappear on
    // completion. Do not rejoin or send gameplay commands to drive the match.
    const until = Date.now() + 45_000;
    for (;;) {
      const memberships = await Promise.all([host, guest].map(home));
      check(memberships.every(m => m.code === null), "An intentional leave kept an active seat");
      if (memberships.every(m => !m.rejoin)) break;
      check(Date.now() < until, "Bot-only match did not finish");
      await sleep(2_000);
    }
    const final = await Promise.all(pages.slice(2).map(home));
    check(final.every(m => m.code === null && !m.rejoin), "A lobby member remained active");
    return { returningPlayers: 8, lobbyDepartures: 6, offlineBallots: 2,
      botTakeover: true, identityRestored: true, activeSeats: 0 };
  } catch (error) {
    // Clean up only the room created here, never an unrelated active game.
    let cleanupFailed = false;
    for (const page of [...pages].reverse()) {
      try {
        if ((await home(page)).code === code) {
          await page.locator(".seat-self").waitFor();
          await leave(page);
        }
      } catch { cleanupFailed = true; }
    }
    if (cleanupFailed) throw new Error("Disruption check failed and cleanup could not be verified");
    throw error;
  }
}
