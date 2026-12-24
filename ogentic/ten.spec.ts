import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { ports } from "./ports";
import defaults from "../preview/variant-defaults.json";
import { finishTen, millers, nominating, openTen, startTen, steer, watch, type Format } from "./ten";

const { origin, apiOrigin } = ports(4417);
const endpoint = apiOrigin + "/command";
const formats = ["mission", "election", "hunt", "hearing", "marshal"] as const satisfies readonly Format[];
const worlds = ["court", "orbit", "bay", "spy", "court"] as const;

for (const mode of formats) test(`ten players finish ${mode} with a Good win`, async ({}, info) => {
  const table = await openTen(endpoint, mode);
  await startTen(table);
  const { views, answers } = await finishTen(table, "good");
  for (const v of views) {
    expect(v.winner).toBe("good");
    // Everyone sees the same full reveal, and the table takes no more moves.
    expect(v.variantView!.players.every(p => p.role && p.side)).toBe(true);
    expect(v.actions).toEqual([]);
  }
  const { wave } = views[0].variantView!;
  expect((await table.send(3, { type: "respond", revision: views[0].revision, wave, choice: 0 })).ok).toBe(false);
  await info.attach("simultaneous-answers", { body: JSON.stringify(answers), contentType: "application/json" });
});

for (const [label, mode, variant] of [...formats.map(mode => [mode, mode, defaults[mode]] as const), ["millers", "hunt", millers] as const])
  test(`${label} reaches a win for either side at every smaller table`, async () => {
    // Each table is its own room, so the sizes can play side by side.
    await Promise.all([5, 6, 7, 8, 9].map(async size => {
      for (const goal of ["good", "evil"] as const) {
        const table = await openTen(endpoint, mode, { size, variant });
        await startTen(table);
        const { views } = await finishTen(table, goal);
        expect(views).toHaveLength(size);
        for (const v of views) expect(v.winner, `${size} players`).toBe(goal);
      }
    }));
  });

for (const [label, mode, size, variant] of [["mission", "mission", 20, defaults.mission], ["election", "election", 20, defaults.election],
  ["hunt", "hunt", 20, defaults.hunt], ["millers", "hunt", 20, millers], ["hearing", "hearing", 20, defaults.hearing],
  ["marshal", "marshal", 20, defaults.marshal]] as const)
  test(`${size} players finish ${label} with a win for either side`, async ({}, info) => {
    test.setTimeout(240_000);
    for (const goal of ["good", "evil"] as const) {
      const table = await openTen(endpoint, mode, { size, variant });
      const began = Date.now();
      await startTen(table);
      const { views, answers } = await finishTen(table, goal);
      expect(views).toHaveLength(size);
      for (const v of views) expect(v.winner).toBe(goal);
      await info.attach(goal, { body: JSON.stringify({ answers, seconds: (Date.now() - began) / 1000,
        largestView: Math.max(...views.map(v => JSON.stringify(v).length)) }), contentType: "application/json" });
    }
  });

for (const [index, mode] of formats.entries()) test(`ten browsers play ${mode} to an Evil win`, async ({ browser }, info) => {
  const table = await openTen(endpoint, mode, { theme: worlds[index] });
  const faults: string[] = [];
  const pages: Page[] = await Promise.all(table.ids.map(async (id, seat) => {
    const context = await browser.newContext({ baseURL: origin, viewport: { width: 360, height: 800 } });
    await context.addInitScript(id => localStorage.setItem("gambit-test-seat", id), id);
    const page = await context.newPage();
    page.on("pageerror", error => faults.push(`seat ${seat}: ${error.message}`));
    page.on("response", async response => {
      if (response.url() !== endpoint || response.request().method() !== "POST" || !response.ok()) return;
      const view = await response.json().catch(() => null);
      if (view?.players && view.me !== seat) faults.push(`seat ${seat} received seat ${view.me}`);
    });
    await page.goto("/game/" + table.code);
    return page;
  }));
  const views = await startTen(table);
  const check = watch(mode);
  const pending = check(views);
  await Promise.all(pages.map(async (page, seat) => {
    const role = page.getByTestId("variant-role");
    await expect(page.getByTestId("variant-table")).toBeVisible();
    await expect(role).toBeHidden();
    await page.getByText("Your role and clues").click();
    await expect(role).toHaveText(views[seat].variantView!.character!.name);
    await expect(page.locator(".room")).toHaveAttribute("data-theme", worlds[index]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }));

  // Everyone who can act taps a choice on their own screen at the same moment.
  expect(nominating(pending[0].variantView!)).toBe(false);
  await Promise.all(pending.map(v => pages[v.me].getByTestId("variant-choice").nth(steer("evil", v, views)).click()));
  await expect.poll(async () => (await table.read(0)).revision).toBe(views[0].revision + pending.length);

  // A reload mid-game returns the same seat with its role covered again.
  await pages[9].reload();
  await expect(pages[9].getByTestId("variant-table")).toBeVisible();
  await expect(pages[9].getByTestId("variant-role")).toBeHidden();
  await pages[9].getByText("Your role and clues").click();
  await expect(pages[9].getByTestId("variant-role")).toHaveText(views[9].variantView!.character!.name);

  const end = await finishTen(table, "evil", check);
  expect(end.views[0].winner).toBe("evil");
  const labels = end.views[0].variantView!.players.map(p => p.roleName ?? p.role!);
  await Promise.all(pages.map(async page => {
    await expect(page.getByRole("heading", { name: "Game complete" })).toBeVisible({ timeout: 15_000 });
    const roster = page.locator(".roster .seat-note");
    for (const [seat, label] of labels.entries()) await expect(roster.nth(seat)).toContainText(label);
  }));
  await pages[0].screenshot({ path: info.outputPath(mode + "-reveal.png"), fullPage: true });
  await info.attach("simultaneous-answers", { body: JSON.stringify(end.answers), contentType: "application/json" });
  expect(faults).toEqual([]);
  await Promise.all(pages.map(page => page.context().close()));
});

test("five full rooms recover when all fifty players miss the same deadline", async () => {
  await Promise.all(formats.map(async mode => {
    // Ten seconds leaves room to disconnect ten people before the first deadline.
    const table = await openTen(endpoint, mode, { timers: { vote: 10, team: 10, action: 10, day: 10 } });
    const start = await startTen(table);
    const pending = watch(mode)(start).map(v => v.me);
    const deadline = start[pending[0]].deadline!;
    const seat = (v: (typeof start)[number]) => ({ me: v.me, member: v.meMember, role: v.variantView!.role, identity: v.variantView!.identity });

    // Seat 8 drops out and returns before the deadline. That must not add time.
    await table.play(8, { type: "leave", revision: (await table.read(8)).revision });
    expect((await table.send(8, { type: "view" })).ok).toBe(false);
    const back = await table.play(8, { type: "rejoin" });
    expect(seat(back)).toEqual(seat(start[8]));
    expect(back.deadline).toBe(start[8].deadline);

    for (const i of start.keys()) await table.play(i, { type: "leave", revision: (await table.read(i)).revision });
    expect(Date.now()).toBeLessThan(deadline);
    // A stranger cannot take an abandoned seat.
    const stranger = await fetch(endpoint, {
      method: "POST", headers: { authorization: "Bearer " + randomUUID(), "content-type": "application/json" },
      body: JSON.stringify({ id: randomUUID(), type: "rejoin", code: table.code }),
    });
    expect(stranger.ok).toBe(false);
    await new Promise(resolve => setTimeout(resolve, deadline - Date.now() + 1500));

    await Promise.all(start.map((_, i) => table.play(i, { type: "rejoin" })));
    const views = await table.all();
    for (const [i, v] of views.entries()) {
      expect(seat(v)).toEqual(seat(start[i]));
      expect(v.timeoutCount).toBe(pending.includes(i) ? 1 : 0);
    }
    expect(views[0].variantView!.wave).toBeGreaterThan(start[0].variantView!.wave);
    // The next decision has its own full clock and the table plays on.
    const next = watch(mode)(views);
    expect(next[0].deadline).toBeGreaterThan(deadline);
  }));
});
