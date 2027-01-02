import { test, expect, type APIRequestContext, type Browser } from "@playwright/test";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { Score } from "@soundsculpt/sdk/score";
import { ports } from "./ports";
import classic from "../preview/variant-classic.json";
import defaults from "../preview/variant-defaults.json";
import type { View } from "../preview/game";
import { eventsBetween, factsOf, followMatch, isQuietOnPurpose, publicTable, type PublicTable } from "../preview/score";
import { game, score } from "../preview/score-files";

const { origin, apiOrigin } = ports(4417);

/** Every seat's view as a match moves, played by the real rules. */
async function* played(seats: number, seed: number) {
  const run = spawn("cargo", ["run", "-q", "--locked", "-p", "gambit-rules", "--example", "hunt_views", String(seats), String(seed)],
    { cwd: resolve(__dirname, "../backend"), stdio: ["ignore", "pipe", "inherit"] });
  const exit = once(run, "exit");
  for await (const line of createInterface({ input: run.stdout })) yield JSON.parse(line) as View[];
  expect((await exit)[0]).toBe(0);
}

/** One seat's speaker, and everything it was told. */
function speaker() {
  const told: string[] = [];
  return { told, match: followMatch(Score.log(line => told.push(line))) };
}

/** The first seat whose speaker would be told something else. */
const split = (told: string[]) => told.find(t => t !== told[0]);

for (const [seats, seed] of [[5, 1], [8, 1], [8, 2], [12, 3], [20, 1]] as const)
  test(`${seats} seats hear the same night watch, match ${seed}`, async () => {
    const speakers = Array.from({ length: seats }, speaker);
    const { told } = speakers[0];
    let caught = false;
    let before: View | undefined;
    let secretMoves = 0;
    const moments = new Set<string>();
    for await (const views of played(seats, seed)) {
      const count = told.length;
      views.forEach((view, i) => speakers[i].match.update(view));
      expect(split(speakers.map(s => s.told.slice(count).join())), `revision ${views[0].revision}`).toBeUndefined();

      const view = views[0];
      moments.add(factsOf(publicTable(view)!).moment);
      // A move made in secret changes the revision. The speaker must not hear that anyone moved.
      if (view.decision?.kind === "secret" && view.decision.id === before?.decision?.id) {
        secretMoves++;
        expect(view.revision).toBeGreaterThan(before.revision);
        expect(told).toHaveLength(count);
      }
      // The check above has to notice a mapping that reads something private.
      caught ||= split(views.map(v => JSON.stringify({ ...factsOf(publicTable(v)!), owed: v.actions.length }))) !== undefined;
      before = view;
    }
    expect(caught, "a leak went unnoticed").toBe(true);
    expect(secretMoves).toBeGreaterThan(0);
    for (const moment of ["lobby", "briefing", "night", "day", "vote"]) expect(moments).toContain(moment);
    expect(told.filter(t => t === "cue opening-hit")).toHaveLength(1);
    expect(told).toContain("cue elimination");
    expect(told.at(-1)).toBe("cue final-hit");
    expect(told.filter(t => t.startsWith("refused"))).toEqual([]);
  });

const table: PublicTable = { revision: 2, pace: "public", step: "floor", startedAt: 1, seats: 8, alive: 8 };

test("the score files are complete", () => {
  const live = Score.create({ score, game }, { phase: "release" });
  expect(live.warnings).toEqual([]);
  live.close();
});

test("an ending has its own music, and a draw goes back to the lobby's", () => {
  const ending = (winner?: string) => factsOf({ ...table, pace: "finished", winner }).moment;
  expect([ending("good"), ending("evil"), ending("draw"), ending("independent"), ending()])
    .toEqual(["good", "evil", "lobby", "lobby", "lobby"]);
});

test("Day is quiet with five of eight left and light with four", () => {
  const day = (alive: number) => isQuietOnPurpose(factsOf({ ...table, alive }));
  expect([8, 5, 4, 2].map(day)).toEqual([true, true, false, false]);
  expect(isQuietOnPurpose(factsOf({ ...table, pace: "secret" }))).toBe(false);
  expect(factsOf({ ...table, alive: 2 }).tension).toBe(1);
});

test("a fresh join hears now, and nothing that already happened", () => {
  expect(eventsBetween(undefined, { ...table, alive: 3 })).toEqual([]);
  const names = eventsBetween({ ...table, revision: 1, pace: "lobby" }, { ...table, pace: "finished", alive: 7 }).map(e => e.name);
  expect(names).toEqual(["match.start", "player.out", "match.end"]);
});

test("classic Hunt and the other games have no music", () => {
  const view = (variant: unknown) => ({ variant, phase: "lobby", revision: 1, players: [] }) as unknown as View;
  expect(publicTable(view(defaults.hunt))).toBeDefined();
  for (const variant of [classic.hunt, defaults.mission, defaults.hearing, null]) expect(publicTable(view(variant))).toBeUndefined();
});

/** A lobby of five guests, ready to start. */
async function seated(browser: Browser, request: APIRequestContext) {
  const ids = Array.from({ length: 5 }, () => randomUUID());
  let view: View | undefined;
  const send = async (i: number, type: string, fields: object = {}) => {
    const reply = await request.post(apiOrigin + "/command", { headers: { Authorization: "Bearer " + ids[i] },
      data: { id: randomUUID(), type, tableVersion: 2, code: view?.code, revision: view?.revision, ...fields } });
    expect(reply.ok(), type).toBe(true);
    view = await reply.json() as View;
  };
  await send(0, "create");
  await send(0, "confirm", { name: "Player 0" });
  await send(0, "settings", { size: 5, variant: defaults.hunt });
  for (let i = 1; i < 5; i++) {
    await send(i, "join");
    await send(i, "confirm", { name: "Player " + i });
  }
  const open = async (i: number, query: string) => {
    const page = await browser.newPage();
    const lines: string[] = [];
    const outside: string[] = [];
    page.on("console", message => { if (message.text().startsWith("[score]")) lines.push(message.text().slice(8)); });
    page.on("request", r => { if (/^http/.test(r.url()) && ![origin, apiOrigin].includes(new URL(r.url()).origin)) outside.push(r.url()); });
    await page.addInitScript(id => {
      localStorage.setItem("gambit-test-seat", id);
      // Listens to whatever reaches the speakers.
      const connect = AudioNode.prototype.connect as (...to: unknown[]) => AudioNode;
      const meters: AnalyserNode[] = [];
      AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
        if (to[0] instanceof AudioDestinationNode && !(to[0].context instanceof OfflineAudioContext)) {
          const meter = new AnalyserNode(to[0].context, { fftSize: 32768 });
          meters.push(meter);
          connect.call(this, meter);
        }
        return connect.apply(this, to);
      } as typeof connect;
      Object.assign(window, { peak: () => Math.max(0, ...meters.map(meter => {
        // A meter keeps its last reading while the sound is suspended.
        if (meter.context.state !== "running") return 0;
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return samples.reduce((top, s) => Math.max(top, Math.abs(s)), 0);
      })) });
    }, ids[i]);
    await page.goto(`${origin}/game/${view!.code}${query}`);
    const peak = () => page.evaluate(() => (window as unknown as { peak(): number }).peak());
    return { page, lines, outside, peak };
  };
  return { send, open };
}

test("a game with ?score=log follows a live match, and no other game mentions it", async ({ browser, request }) => {
  const { send, open } = await seated(browser, request);
  const speaker = await open(0, "?score=log");
  const phone = await open(1, "");
  await expect.poll(() => speaker.lines).toEqual(["facts moment lobby, tension 0"]);
  await send(0, "start");
  await expect.poll(() => speaker.lines.slice(1)).toEqual(["facts moment briefing, tension 0", "cue opening-hit"]);
  await expect(phone.page.locator(".dock")).toBeVisible();
  expect(phone.lines).toEqual([]);
  await expect(phone.page.locator(".table-sound")).toHaveCount(0);
  // A reload rejoins the briefing without the opening hit.
  speaker.lines.length = 0;
  await speaker.page.reload();
  await expect.poll(() => speaker.lines.filter(l => l !== "close")).toEqual(["facts moment briefing, tension 0"]);
  await Promise.all([speaker.page.close(), phone.page.close()]);
});

test("a game with ?score=play sounds after a tap, without a key or another site", async ({ browser, request }) => {
  const { send, open } = await seated(browser, request);
  const { page, lines, outside, peak } = await open(0, "?score=play");
  const button = page.locator(".table-sound button");
  await expect(button).toHaveText("Play table sound");
  await expect(button).toBeEnabled();
  expect(await peak()).toBe(0);
  await button.click();
  await expect(button).toHaveText("Mute table sound", { timeout: 20_000 });
  await expect.poll(peak).toBeGreaterThan(0.001);
  const lobby = await peak();
  await send(0, "start");
  await expect.poll(peak, { timeout: 15_000 }).toBeGreaterThan(lobby * 3);
  await page.getByRole("button", { name: "Ready", exact: true }).click();
  await button.click();
  await expect(button).toHaveText("Play table sound");
  await expect.poll(peak).toBe(0);
  await button.click();
  await expect.poll(peak, { timeout: 15_000 }).toBeGreaterThan(0.001);
  expect(outside).toEqual([]);
  expect(lines).toEqual([]);
  await page.screenshot({ path: test.info().outputPath("table.png") });
  await page.close();
});
