import { expect, test, type Page } from "@playwright/test";
import type { Theme, View } from "../preview/game";

const cast = ["Seer", "Oracle", "Guardian", "Tracker", "Villager", "Soldier",
  "Assassin", "Fixer", "Phantom", "Saboteur"];

function fixture(theme: Theme, phase: "final" | "finished", last = "Saboteur"): View {
  return {
    code: "SAMPLE", revision: phase === "final" ? 1 : 2, phase, theme, host: 0, me: 0,
    size: 10, leader: 1, round: 3, good: 3, evil: 0, rejections: 0, missionSize: 4,
    mode: "final", actions: [], team: [], log: [],
    ...(phase === "finished" && { winner: "good", reason: "The Assassin missed the Seer" }),
    players: cast.map((role, i) => ({
      name: "Player " + (i + 1), bot: i >= 5, alive: i !== 4, disguise: i + 1,
      ...(phase === "finished" || i === 0
        ? { role: i === 9 ? last : role, team: i < 6 ? "good" : "evil" }
        : i >= 6 && i !== 9 ? { hint: "Evil" } : {}),
    })),
  };
}

async function checkLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator(".room").evaluate(room => room.getAnimations({ subtree: true })
    .filter(a => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length)).toBe(0);
}

test("44 named stories and decoded portraits, 40 disguises and private ten-seat mobile finales", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const names = new Set<string>(), stories = new Set<string>(), art = new Set<string>(), masks = new Set<string>();
  let view: View;
  await page.route("**/command", route => route.fulfill({ json: route.request().postDataJSON()?.type === "active" ? {code:null} : view }));
  for (const theme of ["court", "orbit", "bay", "spy"] as const) {
    await test.step(theme, async () => {
      view = fixture(theme, "final");
      await page.goto("/game/SAMPLE");
      const seats = page.locator(`[data-theme="${theme}"] .seat-list .seat`);
      await expect(seats).toHaveCount(10);
      const masksHere = await seats.evaluateAll(rows => rows.map(row => {
        const svg = row.querySelector<SVGSVGElement>(".seat-avatar svg");
        if (!svg || !svg.getBBox().width || !svg.getBoundingClientRect().width) throw Error("Missing disguise");
        return svg.innerHTML;
      }));
      masksHere.forEach(mask => masks.add(mask));
      await expect(page.locator(".unmasked, .cast-portrait")).toHaveCount(0);
      await expect(page.locator(".character-story")).toBeHidden();
      await expect(page.locator(".role-hints")).toBeHidden();
      const toggle = page.locator(".role-card summary");
      await toggle.click();
      await expect(page.locator(".role-detail h2")).toHaveText("Seer");
      await expect(page.locator(".character-story")).toBeVisible();
      const own = await page.locator(".character-story").innerText();
      await expect(page.locator(".role-hints li")).toHaveCount(3);
      await expect(page.locator(".roster")).not.toContainText(own);
      await checkLayout(page);
      await toggle.click();
      await expect(page.locator(".character-story")).toBeHidden();

      // A second legal ten-seat deal covers the eleventh role without inventing an extra seat.
      for (const last of ["Saboteur", "Minion"]) {
        view = fixture(theme, "finished", last);
        await page.reload();
        const cards = page.locator(".unmasked");
        await expect(cards).toHaveCount(10);
        await cards.first().locator("summary").click();
        await expect(cards.first().locator("p")).toHaveText(own);
        await checkLayout(page);
        const decoded = await cards.evaluateAll(nodes => Promise.all(nodes.map(async node => {
          const thumbnail = node.querySelector<HTMLElement>(".cast-portrait > *")!;
          const img = thumbnail.querySelector("img") ?? new Image();
          const css = getComputedStyle(thumbnail);
          if (!img.src) img.src = css.backgroundImage.slice(5, -2);
          await img.decode();
          if (!img.naturalWidth || !img.naturalHeight || !thumbnail.getBoundingClientRect().width)
            throw Error("Portrait did not render");
          if (img.currentSrc !== img.src) throw Error("Animated portrait selected with reduced motion");
          // Painted characters share image sheets. A unique illustration includes its crop.
          const source = img.src.startsWith("blob:") ? await (await fetch(img.src)).text() : img.src;
          const bytes = new TextEncoder().encode(source + css.backgroundPosition);
          const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
          return { name: node.querySelector("summary")!.textContent!.trim(),
            story: node.querySelector("p")!.textContent!.trim(), image: hash.join("-") };
        })));
        for (const entry of last === "Minion" ? decoded.slice(-1) : decoded) {
          expect(entry.name.length).toBeGreaterThan(0);
          expect(entry.story.length).toBeGreaterThan(40);
          names.add(entry.name);
          stories.add(entry.story);
          art.add(entry.image);
        }
      }
    });
  }
  expect([names.size, stories.size, art.size, masks.size]).toEqual([44, 44, 44, 40]);
});

test("twenty seats wear twenty different disguises in every world", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  let view: View;
  await page.route("**/command", route => route.fulfill({ json: route.request().postDataJSON()?.type === "active" ? {code:null} : view }));
  for (const theme of ["court", "orbit", "bay", "spy"] as const) {
    const base = fixture(theme, "final");
    view = { ...base, size: 20, players: Array.from({ length: 20 }, (_, i) => ({
      ...base.players[i % 10], name: "Player " + (i + 1), disguise: i + 1, ...(i ? { role: undefined, team: undefined } : {}) })) };
    await page.goto("/game/SAMPLE");
    const seats = page.locator(`[data-theme="${theme}"] .seat-list .seat`);
    await expect(seats).toHaveCount(20);
    const shown = await seats.evaluateAll(rows => rows.map(row => {
      const avatar = row.querySelector(".seat-avatar")!;
      if (!avatar.querySelector<SVGSVGElement>("svg")?.getBoundingClientRect().width) throw Error("Missing disguise");
      // Gradient ids differ on every seat, so compare the drawing without them.
      return avatar.innerHTML.replace(/(id="|url\(#)[^-)"]*-/g, "$1").replace(/data-mask="[^"]*"/, "");
    }));
    expect(new Set(shown).size, theme).toBe(20);
    await checkLayout(page);
    await page.screenshot({ path: info.outputPath(theme + "-twenty.png"), fullPage: true });
  }
});
