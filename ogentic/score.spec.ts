import { test, expect, type APIRequestContext, type Browser } from "@playwright/test";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { ports } from "./ports";
import defaults from "../preview/variant-defaults.json";
import type { View } from "../preview/game";
import { cuesBetween, followMatch, midnightWatch, publicTable, sceneFor, type PublicTable } from "../preview/score";
import { createScore, type Report, type ScorePlayer } from "../sdk/score";
import { logPlayer } from "../sdk/log-player";

const { origin, apiOrigin } = ports(4417);

/** Every seat's view as a match moves, played by the real rules. */
async function* played(seats: number, seed: number) {
  const run = spawn("cargo", ["run", "-q", "--locked", "-p", "gambit-rules", "--example", "hunt_views", String(seats), String(seed)],
    { cwd: resolve(__dirname, "../backend"), stdio: ["ignore", "pipe", "inherit"] });
  const exit = once(run, "exit");
  for await (const line of createInterface({ input: run.stdout })) yield JSON.parse(line) as View[];
  expect((await exit)[0]).toBe(0);
}

/** Records exactly what a player is told. */
function recorder() {
  const heard: string[] = [];
  let report: Report = () => {};
  const player: ScorePlayer = {
    start(to) { report = to; report("status", "playing"); },
    show: moment => { heard.push(JSON.stringify(moment)); },
    cue: name => { heard.push("cue " + name); },
    pause() {}, resume() {}, close() {},
  };
  return { heard, player, report: ((event, value) => report(event, value)) as Report };
}

/** The first move where two seats' speakers would be told different things. */
const split = (told: string[]) => told.find(t => t !== told[0]);

for (const [seats, seed] of [[5, 1], [8, 1], [8, 2], [12, 3], [20, 1]] as const)
  test(`${seats} seats hear the same night watch, match ${seed}`, async () => {
    const speakers = Array.from({ length: seats }, () => {
      const r = recorder();
      return { ...r, match: followMatch(r.player) };
    });
    let caught = false;
    let before: View | undefined;
    let secretMoves = 0;
    const states = new Set<string>();
    for await (const views of played(seats, seed)) {
      const count = speakers[0].heard.length;
      views.forEach((view, i) => speakers[i].match.update(view));
      expect(split(speakers.map(s => s.heard.slice(count).join())), `revision ${views[0].revision}`).toBeUndefined();

      const view = views[0];
      const table = publicTable(view)!;
      const { state } = sceneFor(table);
      states.add(state);
      expect(midnightWatch.states).toHaveProperty([state]);
      // A move made in secret changes the revision. The speaker must not hear that anyone moved.
      if (view.decision?.kind === "secret" && view.decision.id === before?.decision?.id) {
        secretMoves++;
        expect(view.revision).toBeGreaterThan(before.revision);
        expect(speakers[0].heard).toHaveLength(count);
      }
      // The check above has to notice a mapping that reads something private.
      caught ||= split(views.map(v => JSON.stringify({ ...sceneFor(publicTable(v)!), owed: v.actions.length }))) !== undefined;
      before = view;
    }
    expect(caught, "a leak went unnoticed").toBe(true);
    expect(secretMoves).toBeGreaterThan(0);
    for (const state of ["lobby", "briefing", "secret", "table", "ballot"]) expect(states).toContain(state);
    const { heard } = speakers[0];
    expect(heard.filter(h => h === "cue match.start")).toHaveLength(1);
    expect(heard.filter(h => h === "cue player.out").length).toBeGreaterThan(0);
    expect(heard.at(-1)).toBe("cue match.end");
  });

test("the song covers every state and cue", () => {
  const table: PublicTable = { revision: 2, moment: "public", startsAt: 1, endsAt: null, seats: 8, alive: 8, round: 1 };
  const finished = (winner?: string) => sceneFor({ ...table, moment: "finished", winner }).state;
  expect([finished("good"), finished("evil"), finished("draw"), finished("independent"), finished()])
    .toEqual(["finished.good", "finished.evil", "finished.other", "finished.other", "finished.other"]);
  for (const state of ["finished.good", "finished.evil", "finished.other"]) expect(midnightWatch.states).toHaveProperty([state]);
  const cues = cuesBetween({ ...table, revision: 1, moment: "lobby" }, { ...table, moment: "finished", alive: 7 }).map(c => c.name);
  expect(cues).toEqual(["match.start", "player.out", "match.end"]);
  for (const cue of cues) expect(midnightWatch.cues).toHaveProperty([cue]);
  // A reload starts with nothing to compare, so it cannot replay a death.
  expect(cuesBetween(undefined, { ...table, alive: 3 })).toEqual([]);
  expect(sceneFor({ ...table, alive: 2 }).params.tension).toBe(1);
});

test("a score ignores old and repeated scenes and plays a cue once", () => {
  const { player, heard, report } = recorder();
  const score = createScore(player);
  const day = { state: "day", params: { tension: 0, round: 1 } };
  score.apply({ seq: 5, ...day });
  score.apply({ seq: 5, state: "night", params: {} });
  score.apply({ seq: 4, state: "night", params: {} });
  score.apply({ seq: 6, state: "day", params: { round: 1, tension: 0 } });
  expect(heard).toEqual([JSON.stringify(day)]);
  score.cue("bell", { id: "a" });
  score.cue("bell", { id: "a" });
  expect(heard.slice(1)).toEqual(["cue bell"]);
  // A cue that arrives while the phone is interrupted is gone for good.
  report("status", "interrupted");
  score.cue("bell", { id: "b" });
  report("status", "playing");
  score.cue("bell", { id: "b" });
  expect(heard).toHaveLength(2);
});

test("a slow player starts from the newest scene", () => {
  const shown: string[] = [];
  let report: Report = () => {};
  const score = createScore({ start: to => { report = to; }, show: m => { shown.push(m.state); }, cue() {}, pause() {}, resume() {}, close() {} });
  score.apply({ seq: 1, state: "lobby", params: {} });
  score.apply({ seq: 2, state: "night", params: {} });
  expect(shown).toEqual([]);
  report("status", "locked");
  expect(shown).toEqual(["night"]);
});

test("a broken player or listener never reaches the game", () => {
  const broken = () => { throw Error("no audio"); };
  const { player } = recorder();
  const score = createScore({ ...player, show: broken, close: broken });
  const statuses: string[] = [];
  score.on("status", s => statuses.push(s));
  score.apply({ seq: 1, state: "day", params: {} });
  expect(score.status).toBe("failed");
  score.apply({ seq: 2, state: "night", params: {} });
  score.cue("bell", { id: "a" });
  score.close();
  expect(statuses).toEqual(["failed"]);
  expect(createScore({ ...player, start: broken }).status).toBe("failed");
  const closing = createScore({ ...player, close: broken });
  closing.close();
  expect(closing.status).toBe("closed");
});

test("the stand-in reports sections, layers and words the song does not know", () => {
  const lines: string[] = [];
  const warnings: string[] = [];
  const score = createScore(logPlayer(midnightWatch, line => lines.push(line)));
  score.on("warning", w => warnings.push(w.code + " " + w.detail));
  score.apply({ seq: 1, state: "secret", params: { tension: 0 }, window: { startsAt: 1000, endsAt: 61000 } });
  // The next night step has a new clock and the same music.
  score.apply({ seq: 2, state: "secret", params: { tension: 0 }, window: { startsAt: 61000, endsAt: 121000 } });
  score.apply({ seq: 3, state: "toString", params: { tension: 0.3 } });
  score.cue("toString", { id: "a" });
  score.cue("player.out", { id: "b" });
  expect(lines).toEqual(["section silence -> night, resolves after 60s", "mix bass 0%, drums 0%",
    "unknown state toString, keeping night", "mix bass 50%, drums 0%", "unknown cue toString", "cue player.out plays low-impact"]);
  expect(warnings).toEqual(["unknown_state toString", "unknown_cue toString"]);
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
  const open = async (i: number, query: string, frame?: string) => {
    const page = await browser.newPage();
    const lines: string[] = [];
    page.on("console", message => { if (message.text().startsWith("[score]")) lines.push(message.text().slice(8)); });
    await page.addInitScript(id => localStorage.setItem("gambit-test-seat", id), ids[i]);
    await page.route("http://localhost:3061/**", route => frame ? route.fulfill({ contentType: "text/html", body: frame }) : route.abort());
    await page.goto(`${origin}/game/${view!.code}${query}`);
    return { page, lines };
  };
  return { send, open };
}

test("a game with ?score=log follows a live match, and no other game mentions it", async ({ browser, request }) => {
  const { send, open } = await seated(browser, request);
  const speaker = await open(0, "?score=log");
  const phone = await open(1, "");
  await expect.poll(() => speaker.lines).toContain("section silence -> lobby");
  await send(0, "start");
  await expect.poll(() => speaker.lines).toEqual(["section silence -> lobby", "mix bass 0%, drums 0%",
    "section lobby -> briefing, resolves after 45s", "cue match.start plays opening-bell"]);
  await expect(phone.page.locator(".dock")).toBeVisible();
  expect(phone.lines).toEqual([]);
  await expect(phone.page.locator("iframe")).toHaveCount(0);
  // A reload rejoins the briefing without ringing the bell again.
  speaker.lines.length = 0;
  await speaker.page.reload();
  await expect.poll(() => speaker.lines).toContain("mix bass 0%, drums 0%");
  expect(speaker.lines.filter(l => l !== "close")).toEqual(["section silence -> briefing, resolves after 45s", "mix bass 0%, drums 0%"]);
  await Promise.all([speaker.page.close(), phone.page.close()]);
});

// Stands in for SoundSculpt's page. Logs what it is told, and unlocks on a tap as a browser requires.
const soundPage = `<button>Play table sound here</button><script>
  onmessage = ({ data, ports: [port], source }) => {
    if (data.type !== "score:hello" || data.version !== 1 || source !== parent) return;
    const tell = (event, value) => port.postMessage({ event, value });
    port.onmessage = ({ data }) => console.info("[score] " + (data.moment?.state ?? data.name));
    document.querySelector("button").onclick = () => tell("status", "playing");
    tell("status", "nonsense");
    tell("section", { to: 1 });
    tell("status", "locked");
  };
</script>`;

test("a game with ?score=play tells a frame what to play", async ({ browser, request }) => {
  const { send, open } = await seated(browser, request);
  const speaker = await open(0, "?score=play", soundPage);
  const silent = await open(1, "?score=play");
  await expect.poll(() => speaker.lines).toEqual(["lobby"]);
  await speaker.page.frameLocator("iframe").getByRole("button").click();
  await send(0, "start");
  await expect.poll(() => speaker.lines).toEqual(["lobby", "briefing", "match.start"]);
  // Without an answer from the other site, the frame goes away and the game carries on.
  await expect(silent.page.locator("iframe")).toHaveCount(0, { timeout: 15_000 });
  await expect(silent.page.locator(".dock")).toBeVisible();
  // So does a frame that loads again, because its sound is gone.
  await speaker.page.locator("iframe").evaluate((frame: HTMLIFrameElement) => { frame.src += "&again"; });
  await expect(speaker.page.locator("iframe")).toHaveCount(0);
  await Promise.all([speaker.page.close(), silent.page.close()]);
});
