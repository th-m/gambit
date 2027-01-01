import { test, expect, type APIRequestContext, type Browser, type Route } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { symbols } from "../preview/character-symbols";
import catalog from "../preview/variant-catalog.json";
import { ports } from "./ports";
import defaults from "../preview/variant-defaults.json";
import type { View } from "../preview/game";

const { origin, apiOrigin } = ports(4417);
const names = ["Maya", "Jules", "Robin", "Elliot", "Nina", "Theo", "Sam", "Finn", "Bartholomew", "Ines",
  "Oscar", "Priya", "Quentin", "Rosalind", "Tobias", "Uma", "Vikram", "Wendy", "Xavier", "Yolanda"];

async function create(request: APIRequestContext, mode: keyof typeof defaults | "classic", size = 8, cast = names) {
  const ids = cast.slice(0, size).map(() => randomUUID());
  let code: string | undefined;
  async function send(i: number, type: string, fields: object = {}): Promise<View> {
    const result = await request.post(apiOrigin + "/command", {
      headers: { Authorization: "Bearer " + ids[i] },
      data: { code, type, id: randomUUID(), tableVersion: 2, ...fields },
    });
    if (!result.ok()) throw Error(type + " " + (await result.text()));
    return result.json();
  }
  let v = await send(0, "create");
  code = v.code;
  v = await send(0, "confirm", { name: cast[0], revision: v.revision });
  v = await send(0, "settings", {
    variant: mode === "classic" ? null : defaults[mode],
    size,
    revision: v.revision,
  });
  for (let i = 1; i < size; i++) {
    v = await send(i, "join");
    v = await send(i, "confirm", { name: cast[i], revision: v.revision });
  }
  v = await send(0, "start", { revision: v.revision });
  expect(v.decision?.kind).toBe("opening");
  expect(v.deadline! - v.decision!.startedAt).toBe(45000);
  const read = (i: number) => send(i, "view");
  const all = () => Promise.all(ids.map((_, i) => read(i)));
  async function act(seat: View, type: string, fields: object) {
    return send(seat.me, type, {
      decision: seat.decision!.id,
      prompt: seat.decision!.prompt,
      wave: seat.variantView?.wave,
      revision: seat.revision,
      ...fields,
    });
  }
  async function tab(b: Browser, i: number, width = 390) {
    const p = await b.newPage({ viewport: { width, height: 740 } });
    await p.addInitScript((id) => localStorage.setItem("gambit-test-seat", id), ids[i]);
    await p.goto(origin + "/game/" + code);
    await expect(p.locator(".dock")).toBeVisible();
    return p;
  }
  return { send, read, all, tab, act, start: v };
}

test("the preset selects the artwork and pacing", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("create-room").click();
  await expect(page.getByTestId("game-setup")).toBeVisible();
  await expect(page.locator(".world-picker,.game-timers")).toHaveCount(0);
  await expect(page.locator(".setup-picker small")).toHaveText([
    "Secret Agents",
    "Dead Air",
    "The Velvet Court",
    "Bramble Bay",
    "Wick Hollow",
    "Red Mesa Junction",
  ]);
  await expect(page.locator(".landscape img")).toHaveCount(8);
});

test("every catalog character has a unique symbol", () => {
  expect(Object.keys(symbols).sort()).toEqual(catalog.map((c) => c.id).sort());
  expect(new Set(Object.values(symbols)).size).toBe(catalog.length);
  expect(Object.values(symbols).every(Boolean)).toBe(true);
});

test("paintings follow the public character, hand effect and power, never allegiance", async ({ request, page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let v: View;
  await page.route("**/command", (route) => route.fulfill({
    json: route.request().postDataJSON()?.type === "active" ? { code: null } : v,
  }));
  for (const game of ["hearing", "marshal"] as const) {
    const room = await create(request, game);
    v = room.start;
    const vv = v.variantView!;
    const roster = page.locator(".roster .painted-tile");
    const profile = page.locator(".dock .painted-tile");
    const tile = (el: typeof roster) => el.evaluateAll((tiles) =>
      tiles.map((node) => getComputedStyle(node).backgroundPosition)
    );
    await page.goto("/game/" + v.code);
    await expect(roster).toHaveCount(7);
    await expect(profile).toHaveCount(1);
    const positions = await tile(roster);
    expect(new Set(positions.concat(await tile(profile))).size).toBe(8);
    expect(await tile(page.locator(".sheet .character-detail-row .painted-tile"))).toEqual(await tile(profile));
    const identity = await tile(page.locator(".identity .painted-tile"));
    vv.identity = game === "marshal" ? (vv.identity === "outlaw" ? "deputy" : "outlaw")
      : vv.identity === "Witch" ? "Townsperson" : "Witch";
    await page.reload();
    await expect(roster).toHaveCount(7);
    expect(await tile(roster)).toEqual(positions);
    expect(await tile(page.locator(".identity .painted-tile"))).not.toEqual(identity);
    await page.keyboard.press("Escape");
    await page.locator(".roster button").first().click();
    const seat = vv.players[1];
    await expect(page.locator(".sheet")).toContainText(seat.roleName!);
    await expect(page.locator(".sheet")).toContainText(seat.role === "barrister" ? "Sworn evidence" : seat.ability!);
    expect(await tile(page.locator(".sheet .character-detail-row .painted-tile"))).toEqual([positions[0]]);
    // Exercise every legal design, including the three different accusation
    // strengths and the four different weapon ranges, in one fixture.
    v.decision!.kind = "public";
    v.decision!.closesAt = null;
    delete v.deadline;
    v.actions = [];
    vv.handCards = defaults[game].cards.deck;
    await page.reload();
    const deck = page.locator(".hand .engraving .painted-tile");
    await expect(deck).toHaveCount(vv.handCards.length);
    expect(new Set(await tile(deck)).size).toBe(vv.handCards.length);
    const sheets = await page.locator(".painted-tile").evaluateAll((tiles) =>
      [...new Set(tiles.map((node) => getComputedStyle(node).backgroundImage))]);
    expect(sheets).toHaveLength(2);
    for (const url of sheets) {
      await page.evaluate(async (value) => {
        const image = new Image();
        image.src = value.slice(5, -2);
        await image.decode();
      }, url);
    }
  }
});

test("the hosting badge leaves both footer buttons free", async ({ request, browser }) => {
  const g = await create(request, "classic");
  const p = await g.tab(browser, 0, 320);
  try {
    // Netlify pins this frame over the bottom right corner of the hosted site.
    await p.evaluate(() => {
      const badge = document.createElement("iframe");
      badge.id = "nl-badge-frame";
      badge.style.cssText = "position:fixed;bottom:0;right:0;border:0;width:202px;height:64px;z-index:2147483645";
      document.body.append(badge);
    });
    const badge = (await p.locator("#nl-badge-frame").boundingBox())!;
    for (const name of [".profile", ".restore"]) {
      const button = (await p.locator(".dock " + name).boundingBox())!;
      expect(button.y + button.height).toBeLessThanOrEqual(badge.y);
    }
    await expect(p.locator(".sheet .submit")).toBeInViewport({ ratio: 1 });
  } finally {
    await p.close();
  }
});

test("real opening, crew approval, secret clock and stalled card turn", async ({ request, browser }) => {
  test.setTimeout(245000);
  const [h, m, ...others] = await Promise.all(
    (["hearing", "mission", "classic", "hunt", "marshal", "election"] as const).map((s) =>
      create(request, s),
    ),
  );
  for (const g of [m, ...others]) {
    const p = await g.tab(browser, 0, 320);
    try {
      await expect(p.getByRole("dialog")).toContainText("You win");
      await expect(p.locator(".sheet .guide")).toBeAttached();
      await expect(p.locator(".sheet .identity .character-art")).toBeVisible();
      const cast = g.start.variant?.mode === "marshal";
      await expect(p.locator(".roster .character-art")).toHaveCount(cast ? 7 : 0);
      await expect(p.locator(".dock .character-art")).toHaveCount(cast ? 1 : 0);
      await expect(p.locator(".sheet .submit")).toBeInViewport();
      await p.getByRole("button", { name: "Ready", exact: true }).click();
      await expect(p.locator(".roster>button")).toHaveCount(7);
      await expect(p.locator(".dock")).toBeInViewport();
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    } finally {
      await p.close();
    }
  }
  const opening = await h.all();
  for (const v of opening.filter((v) => v.actions.length)) {
    expect(v.variantView!.identity).toBe("Witch");
    await h.act(v, "respond", { choice: v.variantView!.choices!.findIndex((o) => o.target === 0) });
  }
  expect((await h.read(0)).decision?.kind).toBe("opening");
  const a = await h.tab(browser, 0);
  const b = await h.tab(browser, 1, 820);
  try {
    await expect(a.getByRole("dialog")).toContainText("How to win");
    await expect(a.getByRole("dialog")).toContainText("Draw or play", { timeout: 53000 });
    const before = await h.read(0);
    expect(before.deadline).toBeUndefined();
    expect(before.variantView?.players[0].effects?.find((c) => c.effect === "cat")?.from).toBeNull();
    const first = a.locator(".sheet .card-strip button").first();
    const name = await first.locator("strong").innerText();
    await first.click();
    await a.keyboard.press("Escape");
    await a.locator(".roster button").first().click();
    await expect(a.getByRole("dialog")).toContainText(names[1]);
    await a.locator(".dock .profile").click();
    await expect(a.getByRole("dialog")).toContainText("Placed in secret");
    await a.locator(".restore").click();
    await expect(first).toHaveAttribute("aria-pressed", "true");

    const captain = (await m.all()).find((x) => x.actions.length)!;
    const c = await m.tab(browser, captain.me);
    try {
      const seats = [0, 1, 2];
      for (const i of seats)
        await c.locator(".sheet .pills").getByRole("button", { name: names[i], exact: true }).click();
      await c.getByRole("button", { name: "Submit" }).click();
      await expect(c.getByRole("dialog")).toContainText("Approve this crew?");
      await expect(c.locator(".sheet .pills span")).toHaveText(seats.map((i) => names[i]));
      await c.getByRole("button", { name: "Approve" }).click();
      await c.getByRole("button", { name: "Submit" }).click();
      await expect(c.getByRole("dialog")).toHaveCount(0);
      for (const v of await m.all())
        if (v.actions.length)
          await m.act(v, "respond", { choice: v.variantView!.choices!.findIndex((c) => c.action === "yes") });
      const mission = await m.all();
      expect(mission[0].decision?.kind).toBe("secret");
      expect(mission[0].deadline! - mission[0].decision!.startedAt).toBe(60000);
      const agent = await m.tab(browser, 0, 390);
      try {
        await expect(agent.getByRole("button", { name: "Commit", exact: true })).toBeDisabled();
        await agent.getByRole("button", { name: "Execute", exact: true }).click();
        await agent.getByRole("button", { name: "Commit", exact: true }).click();
        await expect(agent.locator(".restore")).toContainText("Action committed");
      } finally {
        await agent.close();
      }
      for (const v of mission.filter((x) => x.me !== 0 && x.actions.length)) {
        const execute = v.variantView!.choices!.findIndex((c) => c.action === "skip");
        await m.act(v, "respond", { choice: execute });
      }
      expect((await m.read(0)).decision?.id).toBe(mission[0].decision!.id);
      await expect
        .poll(async () => (await m.read(0)).variantView!.missions?.length, {
          timeout: 66000,
          intervals: [2000],
        })
        .toBe(1);
      await c.reload();
      await expect(c.locator(".dock")).toBeVisible();
      if (await c.getByRole("button", { name: "Minimize" }).count())
        await c.getByRole("button", { name: "Minimize" }).click();
      await c.getByRole("button", { name: /Mission 1 · Passed/ }).click();
      await expect(c.locator(".record")).toHaveCount(8);
      await expect(c.locator(".totals [aria-label='3 executed']")).toHaveCount(1);
      await expect(c.locator(".record .good")).toHaveCount(8);
    } finally {
      await c.close();
    }

    const ticker = setInterval(() => {
      void h.all().catch(() => {});
    }, 1800);
    try {
      await h.all();
      for (const p of [a, b])
        await expect(p.getByRole("dialog", { name: "End this phase?" })).toBeVisible({ timeout: 75000 });
      await a.getByRole("button", { name: "Keep playing" }).click();
      await b.getByRole("button", { name: "Vote to end" }).click();
      await expect(b.getByRole("dialog")).toHaveCount(0);
      for (const i of [2, 3, 4]) await h.act(await h.read(i), "endVote", { vote: true });
      expect((await h.read(0)).decision!.poll).toMatchObject({ count: 8, needed: 5, yes: 4 });
      await expect(first).toContainText(name);
      await expect(first).toHaveAttribute("aria-pressed", "true");
      const final = await h.act(await h.read(5), "endVote", { vote: true });
      expect(final.decision!.id).not.toBe(before.decision!.id);
      await Promise.all([a.reload(), b.reload()]);
      for (const p of [a, b]) await expect(p.locator(".dock")).toBeVisible();
      const after = await h.read(0);
      // Some draws immediately start a Conspiracy and pause the draw to resolve it.
      if (after.variantView?.step === "tryalMenu")
        expect(after.variantView!.handCards!.length).toBeGreaterThanOrEqual(
          before.variantView!.handCards!.length + 2,
        );
      expect(after.decision?.id).toBe(final.decision?.id);
    } finally {
      clearInterval(ticker);
    }
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});

test("twenty phones choose a crew, vote together and return to their seats", async ({ request, browser }, info) => {
  test.setTimeout(300_000);
  const g = await create(request, "mission", 20);
  const phones = await Promise.all(g.start.players.map((_, i) => g.tab(browser, i, 360)));
  try {
    await expect.poll(async () => (await g.read(0)).decision?.kind, { timeout: 60_000 }).toBe("public");
    const captain = (await g.all()).find((v) => v.actions.length)!;
    expect(captain.variantView!.table!.crewSize).toBe(6);
    const c = phones[captain.me];
    const pick = c.locator(".sheet .pills button");
    await expect(pick).toHaveCount(20);
    await c.screenshot({ path: info.outputPath("crew.png") });
    for (let i = 0; i < 6; i++) await pick.nth(i).click();
    await expect(pick.nth(7)).toBeDisabled();
    await c.getByRole("button", { name: "Submit" }).click();

    const began = Date.now();
    await Promise.all(phones.slice(0, 18).map(async (p) => {
      await expect(p.getByRole("dialog")).toContainText("Approve this crew?");
      await p.getByRole("button", { name: "Approve" }).click();
      await p.getByRole("button", { name: "Submit" }).click();
      await expect(p.getByRole("dialog")).toHaveCount(0);
    }));
    await info.attach("eighteen votes", { body: `${Date.now() - began} ms` });
    // Two people lose their phones before voting, then come back to vote.
    const before = await g.read(18);
    for (const i of [18, 19]) {
      await phones[i].close();
      phones[i] = await g.tab(browser, i, 360);
      await expect(phones[i].getByRole("dialog")).toContainText("Approve this crew?");
    }
    expect((await g.read(18)).variantView!.role).toBe(before.variantView!.role);
    await Promise.all(phones.slice(18).map(async (p) => {
      await p.getByRole("button", { name: "Approve" }).click();
      await p.getByRole("button", { name: "Submit" }).click();
    }));
    await expect.poll(async () => (await g.read(0)).decision?.kind).toBe("secret");
    const mission = await g.all();
    expect(mission.filter((v) => v.actions.length)).toHaveLength(6);
    expect(mission[0].variantView!.approvedVotes!.filter((v) => v === true)).toHaveLength(20);
    const watcher = phones[mission.find((v) => !v.actions.length)!.me];
    await expect(watcher.locator(".roster>button")).toHaveCount(19);
    await watcher.screenshot({ path: info.outputPath("table.png"), fullPage: true });
    for (const p of phones)
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  } finally {
    await Promise.all(phones.map((p) => p.close()));
  }
});

test("a full table fits a small phone in every large format", async ({ request, browser }, info) => {
  test.setTimeout(120_000);
  for (const [mode, size] of [["classic", 20], ["election", 20], ["hunt", 20], ["hearing", 20], ["marshal", 20]] as const) {
    const g = await create(request, mode, size);
    // Salem's Witches choose the Black Cat's owner instead of a plain Ready.
    const seat = (await g.all()).findIndex((v) => !v.actions.length);
    const p = await g.tab(browser, seat, 320);
    try {
      await p.getByRole("button", { name: "Ready", exact: true }).click();
      await expect(p.locator(".roster>button")).toHaveCount(size - 1);
      if (mode === "hearing" || mode === "marshal") {
        // Twenty seats deal every public character once, each with a painting.
        const art = await p.locator(".roster .painted-tile").evaluateAll((tiles) => tiles.map((node) => {
          const css = getComputedStyle(node);
          return css.backgroundImage + css.backgroundPosition;
        }));
        expect(new Set(art).size).toBe(size - 1);
        await expect(p.locator(".roster .character-symbol")).toHaveCount(0);
      }
      if (mode === "marshal") {
        // The seat on the Marshal’s right waits the longest.
        const marshal = g.start.variantView!.table!.marshal!;
        const last = await g.tab(browser, (marshal + size - 1) % size, 320);
        await expect(last.locator(".table-stats")).toContainText("19 turns until yours", { timeout: 60_000 });
        await last.close();
      }
      const boxes = await p.locator(".roster>button").evaluateAll((all) =>
        all.map((b) => ({ height: b.getBoundingClientRect().height, spills: b.scrollWidth > b.clientWidth + 1 })),
      );
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.spills, mode).toBe(false);
      }
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await p.screenshot({ path: info.outputPath(mode + ".png"), fullPage: true });
    } finally {
      await p.close();
    }
  }
});

test("big rosters keep each name's words whole and the Leave controls in the table's colors", async ({ request, browser }, info) => {
  test.setTimeout(120_000);
  const long = ["Bartholomew", "Christopher", "Alexandria", "Maximiliana Montgomery", "Jean-Baptiste", "Constantinople",
    "Priyadarshini", "ALEXANDRINE", "Gwendolynne"];
  const cast = names.map((name, i) => long[i - 1] ?? name);
  await Promise.all((["classic", "mission", "hunt", "election"] as const).map(async (mode) => {
    const g = await create(request, mode, 20, cast);
    const p = await g.tab(browser, 19, 390);
    try {
      await p.getByRole("button", { name: "Ready", exact: true }).click();
      await expect(p.locator(".roster>button")).toHaveCount(19);
      const split = () => p.locator(".roster .name").evaluateAll((all) => all.flatMap((name) => {
        const text = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
        const broken: string[] = [];
        while (text.nextNode()) {
          const node = text.currentNode as Text;
          for (const word of node.data.matchAll(/[^\s-]+-?/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(word[0]);
          }
        }
        return broken;
      }));
      await expect.poll(split, { message: mode }).toEqual([]);
      // The fit follows the column width, as when a phone is turned.
      await p.setViewportSize({ width: 360, height: 740 });
      await expect.poll(split, { message: mode + " narrow" }).toEqual([]);
      const smallest = await p.locator(".roster .name").evaluateAll((all) =>
        Math.min(...all.map((name) => parseFloat(getComputedStyle(name).fontSize))));
      expect(smallest).toBeGreaterThanOrEqual(11);

      await expect(p.locator(".leave-game")).toHaveCSS("box-shadow", "none");
      const leave = p.getByTestId("leave-game");
      const rest = await leave.evaluate((b) => getComputedStyle(b).backgroundColor);
      await leave.hover();
      await leave.evaluate((b) => Promise.all(b.getAnimations().map((a) => a.finished)));
      await expect(leave).toHaveCSS("background-color", rest);
      await p.screenshot({ path: info.outputPath(mode + "-names.png"), fullPage: true });
    } finally {
      await p.close();
    }
  }));
});

test("Inquest explains the seven-second lock to lone and partnered Witches", async ({ request, page }) => {
  const room = await create(request, "hearing");
  const v = (await room.all()).find(s => s.variantView!.identity === "Witch")!;
  const vv = v.variantView!;
  const partner = (v.me + 1) % v.size;
  await page.route("**/command", route => route.fulfill({ json: v }));
  // Two Witch cards can belong to just one person.
  vv.trials = ["Witch", "Not a Witch", "Not a Witch", "Witch"].map(name => ({ name, revealed: false }));
  vv.clues = [];
  await page.goto("/game/" + v.code);
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("your pick locks after 7 seconds");
  await expect(sheet).not.toContainText("choose a target together");
  vv.clues = [[partner, true]];
  vv.trials[3].name = "Not a Witch";
  await page.reload();
  await expect(sheet).toContainText("all living Witches agree for 7 seconds");
  v.players[partner].alive = false;
  v.decision!.kind = "secret";
  vv.step = "tryalConfess";
  vv.coven = { targets: [2], picks: {}, locked: null, lockAt: null };
  await page.reload();
  await expect(sheet.getByRole("heading", { name: "Witch · Choose a target", exact: true })).toBeVisible();
  await page.locator(".profile").click();
  await expect(sheet).toContainText("your pick locks after 7 seconds");
});

test("Inquest keeps a submitted Night private on reload and keeps trial slots in place", async ({ request, page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  const room = await create(request, "hearing");
  const v = (await room.all()).find((s) => s.variantView!.identity === "Witch")!;
  const vv = v.variantView!;
  await page.route("**/command", (route) => route.fulfill({ json: v }));
  const visit = () => page.goto("/game/" + v.code);
  const move = page.locator(".restore");
  const sheet = page.getByRole("dialog");
  v.decision!.kind = "secret";
  vv.step = "tryalConfess";
  vv.clues = [[(v.me + 1) % v.size, true]];
  vv.players[v.me].faces = [{ name: "Not a Witch", by: 1 }, null, null, null];
  vv.coven = { targets: [1, 2], picks: {}, locked: null, lockAt: Date.now() + 8500 };
  vv.choices = [
    { action: "skip", label: "Stay silent" },
    { action: "expose", label: "Reveal Not a Witch · Card 2", target: v.me, slot: 1 },
    { action: "expose", label: "Reveal Not a Witch · Card 4", target: v.me, slot: 3 },
  ];
  await visit();
  await expect(sheet).toContainText(/Locks in [1-7]s/);
  const cards = sheet.locator(".trial-slots button");
  await expect(cards).toHaveText(["1", "2", "3", "4"]);
  await expect(cards.nth(0)).toBeDisabled();
  await expect(cards.nth(2)).toBeDisabled();
  await cards.nth(3).click();
  await expect(cards.nth(3)).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Submit" })).toBeEnabled();
  v.actions = [];
  delete vv.choices;
  vv.coven.locked = 1;
  await page.reload();
  await expect(move).toContainText("Choice submitted");
  await expect(sheet).toHaveCount(0);
  const night = await move.locator("span").innerText();
  await move.click();
  await expect(sheet).toContainText("Witches");
  delete vv.coven;
  vv.clues = [];
  vv.identity = "Townsperson";
  await page.reload();
  await expect(move).toBeEnabled();
  expect(await move.locator("span").innerText()).toEqual(night);
  await move.click();
  await expect(sheet).not.toContainText("Witches");
  vv.step = "tryalSwap";
  vv.log = [
    "Private · You took Not a Witch.",
    "Private · Sam is also a Witch.",
    "Private · Sam appears Evil.",
    "Private · Jules appears Good.",
  ];
  vv.clues = [[6, true]];
  await page.reload();
  await expect(move).toContainText("Conspiracy");
  await expect(move).toContainText("Choice submitted");
  await page.locator(".profile").click();
  await expect(sheet).toContainText("You took Not guilty.");
  await expect(sheet).toContainText("Jules appears to be with the Town.");
  await expect(sheet.locator(".clue").filter({ hasText: "Sam" })).toHaveCount(1);
  await expect(sheet).not.toContainText("appears Evil");
});

test("Inquest shows the saved play, one accusation count and the seat’s actual result", async ({ request, page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  const v = (await create(request, "hearing")).start;
  const vv = v.variantView!;
  await page.route("**/command", (route) => route.fulfill({ json: v }));
  v.decision!.kind = "public";
  v.decision!.closesAt = null;
  v.actions = ["respond"];
  vv.step = "tryalMenu";
  const card = { name: "Sworn evidence", effect: "accuse", power: 3 };
  vv.handCards = [card];
  vv.players[7].effects = [0, 1].map(() => ({ ...card, kind: "accusation", from: 0 }));
  vv.choices = [
    { action: "end", label: "End your turn" },
    ...names.slice(1, v.size).map((name, i) => ({
      action: "accuse", label: card.name + " → " + name, hand: 0, target: i + 1,
    })),
  ];
  await page.goto("/game/" + v.code);
  const sheet = page.getByRole("dialog");
  await expect(sheet.locator("h2")).toHaveText("Play or end turn");
  await sheet.locator(".card-strip button").click();
  await sheet.locator(".targets button").last().click();
  await page.keyboard.press("Escape");
  await page.locator(".roster button").last().click();
  await sheet.getByRole("button", { name: "2 accusation cards" }).click();
  await expect(sheet.getByText("2 from Maya", { exact: true })).toHaveCount(1);
  await page.locator(".restore").click();
  await expect(sheet.locator(".chosen-play")).toHaveText("Sworn evidence → Finn");
  await expect(sheet.locator(".chosen-play")).toBeInViewport({ ratio: 1 });
  vv.choices = vv.choices.slice(0, 1);
  vv.handCards = [];
  await page.reload();
  await expect(sheet.locator("h2")).toHaveText("End your turn");
  v.actions = [];
  v.players[0].alive = false;
  await page.reload();
  await expect(page.locator(".restore")).toContainText("Spectating");
  v.decision!.kind = "finished";
  v.phase = "finished";
  v.winner = "evil";
  vv.side = "evil";
  // A player converted in the last Conspiracy is excluded from the winning side.
  vv.winners = [1, 2];
  await page.reload();
  await expect(page.locator(".finish h2")).toHaveText("Witches win");
  await expect(page.locator(".finish strong")).toHaveText("You lost");
  await page.locator(".profile").click();
  await expect(sheet.locator(".personal strong")).toHaveText("Your objective");
  vv.winners = [0, 1, 2];
  await page.reload();
  await expect(page.locator(".finish strong")).toHaveText("You won");
});

for (const fault of ["stalled reply", "refused retry", "partial reply"] as const) {
  test(`a ${fault} recovers with one saved Black Cat vote`, async ({ request, browser }) => {
    const g = await create(request, "hearing");
    const witch = (await g.all()).find(v => v.actions.includes("respond"))!;
    const page = await g.tab(browser, witch.me);
    const sent: string[] = [];
    let original: Route | undefined;
    try {
      await page.route("**/command", async route => {
        const req = route.request();
        // A refresh would normally confirm the vote before a retry was needed.
        const type = req.postDataJSON()?.type;
        if (type === "view") return route.fulfill({ json: witch });
        if (type !== "respond") return route.continue();
        sent.push(req.postData()!);
        if (sent.length === 1) {
          original = route;
          if (fault === "refused retry") return;
          const response = await route.fetch();
          expect(response.ok()).toBe(true);
          if (fault === "partial reply") return route.fulfill({ response, body: '{"code":' });
          return;
        }
        if (fault === "refused retry") return route.fulfill({ status: 503 });
        return route.continue();
      });
      await page.locator(".sheet .options button").first().click();
      await page.getByRole("button", { name: "Place Black Cat" }).click();
      const sending = page.getByText("Sending your answer");
      if (fault !== "partial reply") {
        await expect(sending).toBeVisible();
        expect(sent).toHaveLength(1);
      }
      await expect.poll(() => sent.length, { timeout: 5000 }).toBe(2);
      if (fault === "refused retry") {
        // The retry was refused. Only the original can still deliver the vote.
        await expect(sending).toBeVisible();
        await original!.continue();
      }
      await expect(sending).toBeHidden();
      await expect(page.getByRole("alert")).toHaveCount(0);
      expect(sent).toHaveLength(2);
      expect(sent[1]).toBe(sent[0]);
      const after = await g.read(witch.me);
      expect(after.revision).toBe(witch.revision + 1);
      expect(after.actions).toEqual([]);
    } finally {
      await page.close();
    }
  });
}

test("the Tracker cue has an icon-only dismiss button that leaves the move intact", async ({ request, page }) => {
  const v = (await create(request, "classic")).start;
  v.phase = "leader";
  v.decision!.kind = "public";
  v.decision!.closesAt = null;
  v.actions = ["vote"];
  await page.route("**/command", route => route.fulfill({ json: v }));
  const cue = page.locator(".private-cue");
  const dismiss = cue.getByRole("button", { name: "Dismiss", exact: true });
  const vote = page.getByRole("dialog").getByRole("button", { name: "Approve" });
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 740 });
    v.beep = "tracker-" + width;
    await page.goto("/game/" + v.code);
    await expect(cue).toContainText("The Tracker’s cue reached you.");
    await expect(dismiss).toHaveText("");
    await expect(dismiss.locator("svg")).toBeVisible();
    await expect(dismiss).toBeInViewport({ ratio: 1 });
    const box = (await dismiss.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await vote.click();
    if (width === 390) {
      await page.getByRole("button", { name: "Minimize" }).focus();
      await page.keyboard.press("Shift+Tab");
      await expect(dismiss).toBeFocused();
      await page.keyboard.press("Enter");
    } else {
      await dismiss.click();
    }
    await expect(cue).toHaveCount(0);
    await expect(vote).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(vote).toBeVisible();
    await expect(cue).toHaveCount(0);
  }
});

test("the narrow dock, private clues and public steps match the current game", async ({ request, page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  let v: View;
  await page.route("**/command", route => route.fulfill({ json: v }));
  for (const game of ["election", "hunt", "marshal"] as const) {
    v = (await create(request, game)).start;
    const vv = v.variantView!;
    v.actions = [];
    v.decision!.kind = "secret";
    v.decision!.closesAt = Date.now() + 59000;
    vv.step = "discardOrder";
    vv.clues = [[1, true]];
    const note = "Private · Jules " + (game === "hunt" ? "appears" : "is") + " Evil.";
    vv.log = [note, note];
    const visit = () => page.goto("/game/" + v.code);
    if (game === "election") {
      for (const step of ["discardOrder", "enactOrder", "executive"]) {
        vv.step = step;
        await visit();
        const timer = page.locator(".restore [role=timer]");
        await expect(timer).toBeInViewport({ ratio: 1 });
        expect(await timer.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const box = el.parentElement!.getBoundingClientRect();
          const lines = [...range.getClientRects()];
          return lines.length === 1 && lines[0].right <= box.right;
        })).toBe(true);
      }
    } else {
      v.decision!.kind = "public";
      v.decision!.closesAt = null;
      vv.step = game === "hunt" ? "seconding" : "duelRescue";
      await visit();
      const slides = page.locator(".slides");
      await expect(slides).toContainText(game === "hunt" ? "Village vote" : "Last chance to recover");
      await expect(slides).not.toContainText(/Table decision|Daybreak/);
      if (game === "hunt") {
        const contrast = await page.getByTestId("leave-game").evaluate(el => {
          const rgb = (s: string) => s.match(/\d+/g)!.slice(0, 3).map(n => Number(n) / 255)
            .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
            .reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], .05);
          const style = getComputedStyle(el);
          return rgb(style.color) / rgb(style.backgroundColor);
        });
        expect(contrast).toBeGreaterThan(4.5);
      }
    }
    if (game === "marshal") continue;
    await page.locator(".profile").click();
    const clue = page.locator(".sheet .clue").filter({ hasText: "Jules" });
    await expect(clue).toHaveCount(1);
    await expect(clue).toContainText(game === "hunt" ? "appears to be with the Pack" : "Quiet");
    if (game === "hunt") {
      vv.log = [];
      vv.impressions = [1];
      await visit();
      await page.locator(".profile").click();
      await expect(clue).toContainText("appears to be with the Pack");
    }
    v.winner = "evil";
    v.decision!.kind = "finished";
    vv.winners = [1];
    await visit();
    await expect(page.locator(".finish h2")).toHaveText(game === "hunt" ? "Pack wins" : "Quiet wins");
    await expect(page.locator(".finish strong")).toHaveText("You lost");
  }
});

test("a finished game brings the outcome above the phone dock, even from a long roster", async ({ request, page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  let v: View;
  await page.route("**/command", route => route.fulfill({ json: v }));
  const summary = page.locator(".finish");
  async function visibleResult(title: string) {
    await expect(summary.locator("h2")).toHaveText(title);
    await expect(page.locator(".restore")).toHaveText(title);
    const box = (await summary.boundingBox())!;
    const dock = (await page.locator(".dock").boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
  }
  for (const mode of ["hearing", "mission", "classic", "election", "hunt", "marshal"] as const) {
    v = (await create(request, mode, mode === "hearing" ? 8 : 20)).start;
    v.decision!.kind = "public";
    v.decision!.closesAt = null;
    v.actions = [];
    await page.goto("/game/" + v.code);
    await page.locator(".roster").waitFor();
    await page.evaluate(() => {
      document.documentElement.style.setProperty("--badge", "64px");
      window.scrollTo(0, document.body.scrollHeight);
    });
    v.winner = "good";
    v.reason = "The game has ended.";
    v.phase = "finished";
    v.revision++;
    v.decision!.id++;
    v.decision!.kind = "finished";
    if (v.variantView) v.variantView.personalWin = false;
    const title = { hearing: "Town wins", mission: "Good wins", classic: "Good wins", election: "Open wins",
      hunt: "Village wins", marshal: "Marshal and deputies win" }[mode];
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await visibleResult(title);
    await expect(page.locator(".roster > button")).toHaveCount(v.size - 1);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByRole("link", { name: "Return home" })).toBeInViewport();
    await page.locator(".restore").click();
    await visibleResult(title);
    await page.reload();
    await visibleResult(title);
    if (mode === "marshal") {
      v.winner = "evil";
      v.variantView!.winners = [1, 2];
      await page.reload();
      await visibleResult("Outlaws win");
      await expect(summary.locator("strong")).toHaveText("You lost");
      v.winner = "independent";
      v.variantView!.winners = [v.me];
      await page.reload();
      await visibleResult("Renegade wins");
      await expect(summary.locator("strong")).toHaveText("You won");
    }
  }
});
