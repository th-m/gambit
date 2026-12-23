import { ports } from "./ports";
import {test,expect,type Page} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {checkPrivateCard, chooseTheme, openRules, playEight, themeNames} from "./eight";
import type { Theme, View } from "../preview/game";

const themes = Object.keys(themeNames) as Theme[];

const endpoint=ports(4417).apiOrigin + "/command";
async function confirm(page: Page, name: string) {
  await page.getByTestId("player-name").fill(name);
  await page.getByTestId("confirm-name").click();
  await expect(page.getByTestId("edit-name")).toBeVisible();
}
async function host(page:Page){
  await page.goto("/");
  await expect(page.getByTestId("player-name")).toHaveCount(0);
  await page.getByTestId("create-room").click();
  await expect(page).toHaveURL(/\/game\/[A-Z0-9]+/);
  await expect(page.getByTestId("start-game")).toBeDisabled();
  await confirm(page, "Indigo");
  const code = page.url().split("/").at(-1)!;
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  await expect(page.getByTestId("room-code")).toHaveText(code);
  return code;
}
test("temporary capacity errors retry the same command and permanent errors stop", async ({ page }) => {
  const creates: string[] = [];
  await page.route(endpoint, async route => {
    const req = route.request();
    if (req.method() !== "POST" || req.postDataJSON().type !== "create") return route.continue();
    creates.push(req.postData()!);
    const status = creates.length <= 2 ? 503 : 400;
    await route.fulfill({ status, headers: { "access-control-allow-origin": "*" }, json: { error: "Test response " + status } });
  });
  await page.goto("/");
  await page.getByTestId("create-room").click();
  await expect(page.getByRole("alert")).toContainText("Test response 400");
  expect(creates).toHaveLength(3);
  expect(new Set(creates).size).toBe(1);
  expect(JSON.parse(creates[0]).id).toBeTruthy();
});

test("a second identity joins by code, resumes, and cannot start for the host",async ({browser,page})=>{
  const code=await host(page);
  const guest=await browser.newPage({viewport:{width:390,height:844}});
  try {
    await guest.goto("/");
    await expect(guest.getByTestId("player-name")).toHaveCount(0);
    const field = guest.getByTestId("invitation-code");
    await field.fill("BAD");
    await field.press("Enter");
    await expect(guest.getByRole("alert")).toContainText("Check the room code");
    await field.fill(code.slice(0,3).toLowerCase() + " " + code.slice(3).toLowerCase());
    await field.press("Enter");
    await expect(guest).toHaveURL(page.url());
    await confirm(guest, "Saffron");
    await guest.goto("/");
    await expect(guest.getByText("Indigo",{exact:true}).first()).toBeVisible();
    await expect(guest.getByTestId("start-game")).toHaveCount(0);
    await expect(page.getByText("Saffron",{exact:true}).first()).toBeVisible();
    expect(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByTestId("start-game").click();
    await expect(guest.getByRole("button",{name:"Approve leader"})).toBeVisible();
    await guest.goto("/");
    await expect(guest.getByRole("button",{name:"Approve leader"})).toBeVisible();
  } finally {await guest.close();}
});
test("host saves the lobby theme across reloads and a middle departure, then Start locks it", async ({ browser, page, request }) => {
  const code = await host(page);
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const hostId = await page.evaluate(() => localStorage.getItem("gambit-test-seat")!);
  const middle = randomUUID();
  const send = (id: string, action: object) => request.post(endpoint, {
    headers: { Authorization: "Bearer " + id }, data: { id: randomUUID(), code, ...action },
  });
  const read = async (): Promise<View> => (await send(hostId, { type: "view" })).json();
  const picker = (theme: Theme) => page.locator(`[name="theme"][value="${theme}"]`);
  const save = page.getByRole("button", { name: "Save settings", exact: true });
  try {
    await expect(picker("court")).toBeChecked();
    await expect(page.getByTestId("start-game")).toBeEnabled();
    for (const theme of themes) await expect(picker(theme)).toHaveAccessibleName(new RegExp(themeNames[theme]));
    const initial = await read();
    expect(initial.theme).toBe("court");
    const seat = await (await send(middle, {type: "join"})).json();
    expect((await send(middle, {type: "confirm", name: "Blue", revision:seat.revision})).ok()).toBe(true);
    await guest.goto("/game/" + code);
    await guest.getByTestId("join-room").click();
    await guest.getByTestId("player-name").fill("Blue");
    await expect(guest.getByRole("alert")).toContainText("taken");
    await expect(guest.getByTestId("confirm-name")).toBeDisabled();
    await confirm(guest,"Saffron");
    await expect(guest.locator(".seat-self")).toBeVisible();
    await expect(guest.locator('[name="theme"]')).toHaveCount(0);
    await expect(page.locator(".seat-total")).toHaveText("3/5");
    const joined = await read();
    const disguise = joined.players[2].disguise;
    const update = { type: "settings", theme: "spy", revision: joined.revision };
    expect((await send(middle, update)).status()).toBe(400);
    expect((await send(hostId, { ...update, revision: initial.revision })).status()).toBe(409);
    expect((await send(hostId, { ...update, theme: "invalid" })).status()).toBe(400);
    expect(await read()).toEqual(joined);
    expect((await send(middle, { type: "leave", revision: joined.revision })).ok()).toBe(true);
    await expect(page.locator(".seat-total")).toHaveText("2/5");
    await expect(guest.locator(".seat-total")).toHaveText("2/5");
    for (const theme of ["orbit", "bay", "court"] as const) {
      await chooseTheme(page, theme);
      await expect(page.getByTestId("start-game")).toBeDisabled();
      await save.click();
      await expect(guest.locator(`[data-theme="${theme}"] .seat-self`)).toHaveAttribute("data-disguise", String(disguise));
      await page.reload();
      await expect(picker(theme)).toBeChecked();
      await expect(save).toBeDisabled();
    }
    await page.getByTestId("start-game").click();
    await expect(page.getByRole("button", {name: "Approve leader"})).toBeVisible();
    await expect(page.locator('[name="theme"]')).toHaveCount(0);
    const started = await read();
    expect(started.players[1].disguise).toBe(disguise);
    expect(new Set(started.players.map(p => p.disguise)).size).toBe(5);
    expect((await send(hostId, { ...update, revision: started.revision })).status()).toBe(400);
    expect(await read()).toEqual(started);
  } finally {
    await guest.close();
  }
});

test("5 isolated identities vote concurrently, with duplicate submission and no secret leakage",async({request})=>{
  const ids=Array.from({length:5},()=>randomUUID());
  const send=async(i:number,body:object,ok=true)=>{
    const r=await request.post(endpoint,{headers:{Authorization:"Bearer "+ids[i]},data:{id:randomUUID(),...body}});
    expect(r.ok(),await r.text()).toBe(ok);
    return r.json();
  };
  const {code,revision}=await send(0,{type:"create"});
  await send(0,{type:"confirm",code,name:"Host",revision});
  await send(1,{type:"view",code},false);
  for(let i=1;i<5;i++){
    const seat=await send(i,{type:"join",code});
    await send(i,{type:"confirm",code,name:"Seat "+i,revision:seat.revision});
  }
  const view=(i:number)=>send(i,{type:"view",code});
  await send(1,{type:"start",code,revision:(await view(1)).revision},false);
  let latest=await send(0,{type:"start",code,revision:(await view(0)).revision});
  for(let i=0;i<5;i++){
    const v=await view(i);
    expect(v.players[v.me].role).toBeTruthy();
    for(const [j,p] of v.players.entries()) if(j!==v.me)expect(p.role).toBeFalsy();
  }
  const act=async(i:number,payload:object)=>{
    const body={id:randomUUID(),code,revision:latest.revision,...payload};
    latest=await send(i,body);
    const again=await send(i,body);
    expect(again.revision).toBe(latest.revision);
  };
  // Everyone saw the same ballot. Retries must count once, even when the
  // next proposal has the same phase and round as the previous one.
  async function voteTogether(seats:number[], vote:boolean) {
    const revision=latest.revision;
    const votes=seats.map(()=>({id:randomUUID(),type:"vote",code,revision,vote}));
    await Promise.all([
      ...seats.map((seat,i)=>send(seat,votes[i])),
      send(seats[0],votes[0]),
    ]);
    latest=await view(0);
    expect(latest.revision).toBe(revision+seats.length+1);
    await send(seats[0],{...votes[0],vote:!vote},false);
    await send(seats[0],{...votes[0],id:randomUUID()},false);
    expect((await view(0)).revision).toBe(latest.revision);
  }
  await voteTogether([0,1,2,3,4],false);
  expect(latest).toMatchObject({phase:"leader",rejections:1});
  await voteTogether([0,1,2,3,4],true);
  expect(latest.phase).toBe("team");
  for(let i=0;i<5;i++)if((await view(i)).actions.includes("skip"))await act(i,{type:"skip"});
  await act(latest.leader,{type:"team",seats:[0,1]});
  for(let i=0;i<5;i++)if((await view(i)).actions.includes("skip"))await act(i,{type:"skip"});
  await voteTogether([0,1],true);
  for(let i=0;i<5;i++)expect(await view(i)).toMatchObject({good:1,evil:0,round:2});
});

for (const theme of themes) test(`solo game finishes from the mobile table using only player controls – ${theme}`, async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",res=>{if(res.status()>=400)errors.push(res.status()+" "+res.url());});
  await host(page);
  const click=async(name:string): Promise<View>=>{
    const next=page.waitForResponse(r=>r.url()===endpoint && r.request().method()==="POST" && r.request().postDataJSON()?.type!=="view");
    await page.getByRole("button",{name,exact:true}).click();
    const response=await next;
    expect(response.ok(),await response.text()).toBeTruthy();
    return response.json();
  };
  await openRules(page);
  await page.getByLabel("Assassin mode").selectOption("double");
  await chooseTheme(page, theme);
  expect((await click("Save settings")).theme).toBe(theme);
  let state=await click("Start game");
  await expect(page.locator(`[data-theme="${theme}"] .seat-self`)).toBeVisible();
  await checkPrivateCard(page, state.players[state.me].role!);
  expect(state.players.filter(p=>p.bot)).toHaveLength(4);
  const disguises=state.players.map(p=>p.disguise);
  expect(new Set(disguises).size).toBe(5);
  expect(state.mode).toBe("double");
  for(let step=0;step<65 && state.phase!=="finished";step++){
    expect(state.theme).toBe(theme);
    expect(state.players.map(p=>p.disguise)).toEqual(disguises);
    expect(state.players.some((p,i)=>i!==state.me && ("role" in p || "team" in p))).toBe(false);
    if(step===1){
      await page.reload();
      await expect(page.locator(`[data-theme="${theme}"] .seat-self`)).toBeVisible();
      await expect(page.locator(".role-detail")).toBeHidden();
    }
    if(state.actions.includes("skip"))state=await click("Skip ability");
    else if(state.actions.includes("team")){
      for(let i=0;i<state.missionSize;i++)await page.locator(".team-option").nth(i).click();
      state=await click("Send team");
    }else if(state.actions.includes("guess")){
      await page.getByLabel("Target").selectOption({index:1});
      state=await click("Confirm guess");
    }else if(state.actions.includes("vote"))state=await click(state.phase==="leader"?"Approve leader":"Pass mission");
    else throw Error("Solo player is stuck in "+state.phase);
  }
  await expect(page.getByRole("heading",{name:"Game complete"})).toBeVisible();
  expect(state.winner).toMatch(/^(good|evil)$/);
  expect(state.theme).toBe(theme);
  expect(state.players.map(p=>p.disguise)).toEqual(disguises);
  expect(state.players.every(p=>p.role && p.team)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({path:`test-results/solo-result-${theme}.png`,fullPage:true});
});

test("two browser identities and three bots finish a full match with the same reveal", async ({ browser, page, request }) => {
  const code = await host(page);
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const screens = [page, guest];
  const errors: string[] = [];
  for (const screen of screens) screen.on("pageerror", error => errors.push(error.message));
  try {
    await guest.goto("/");
    await expect(guest.getByTestId("player-name")).toHaveCount(0);
    await guest.getByTestId("invitation-code").fill(code);
    await guest.getByTestId("join-room").click();
    await expect(guest).toHaveURL(page.url());
    await confirm(guest, "Saffron");
    await expect(page.getByText("Saffron", { exact: true }).first()).toBeVisible();

    // Reserve the Assassin for the finale so every deal plays at least three missions.
    await openRules(page);
  await page.getByLabel("Assassin mode").selectOption("final");
    await page.getByRole("button", { name: "Save settings" }).click();
    await page.getByTestId("start-game").click();
    const ids = await Promise.all(screens.map(screen => screen.evaluate(() => localStorage.getItem("gambit-test-seat"))));
    expect(ids.every(Boolean)).toBeTruthy();
    expect(ids[0]).not.toEqual(ids[1]);
    const send = async (seat: number, action: object): Promise<import("../preview/game").View> => {
      const response = await request.post(endpoint, {
        headers: { Authorization: "Bearer " + ids[seat] },
        data: { id: randomUUID(), code, ...action },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      return response.json();
    };
    const views = () => Promise.all([send(0, { type: "view" }), send(1, { type: "view" })]);
    for (const screen of screens) {
      await expect(screen.getByRole("button", { name: "Approve leader" })).toBeVisible();
      await expect(screen.locator(".role-card summary")).toBeVisible();
      await expect(screen.locator(".role-detail")).toBeHidden();
      await expect(screen.locator(".role-hints")).toBeHidden();
    }
    const initial = await views();
    for (const [seat, view] of initial.entries()) {
      expect(view.me).toBe(seat);
      expect(view.mode).toBe("final");
      expect(view.players.filter(player => player.bot)).toHaveLength(3);
      expect(view.players[seat].role).toBeTruthy();
      await screens[seat].locator(".role-card summary").click();
      await expect(screens[seat].locator(".role-detail h2")).toHaveText(view.players[seat].role!);
      await screens[seat].locator(".role-card summary").click();
    }
    // Drive only legal commands from each seat's filtered view, regardless of the random deal.
    let current = initial;
    for (let step = 0; step < 100 && current[0].phase !== "finished"; step++) {
      expect(current[0].revision).toBe(current[1].revision);
      for (const view of current) {
        for (const [i, player] of view.players.entries()) {
          if (i === view.me) continue;
          expect(player.role).toBeUndefined();
          expect(player.team).toBeUndefined();
        }
      }
      const actor = current.find(view => view.actions.length);
      if (!actor) throw Error("No human can advance " + current[0].phase);
      const { actions, me, revision, players, missionSize } = actor;
      const living = players.flatMap((player, i) => player.alive ? [i] : []);
      if (actions.includes("skip")) await send(me, { type: "skip", revision });
      else if (actions.includes("team")) await send(me, { type: "team", revision, seats: living.slice(0, missionSize) });
      else if (actions.includes("guess")) await send(me, { type: "guess", revision, target: living.find(i => i !== me) });
      else if (actions.includes("vote")) await send(me, { type: "vote", revision, vote: true });
      else throw Error("Unexpected actions " + actions);
      current = await views();
    }
    const [result, peer] = current;
    expect(result.phase).toBe("finished");
    expect(result.winner).toMatch(/^(good|evil)$/);
    expect(Math.max(result.good, result.evil)).toBe(3);
    expect(peer).toMatchObject({
      phase: result.phase, winner: result.winner, reason: result.reason, good: result.good, evil: result.evil,
      revision: result.revision, players: result.players,
    });
    for (const view of initial) {
      const own = result.players[view.me];
      for (const [i, player] of result.players.entries()) {
        expect(player.role).toBeTruthy();
        let expected: string | undefined;
        if (i !== view.me && player.team === "evil" &&
            (own.team === "evil" || (own.role === "Seer" && player.role !== "Saboteur"))) expected = "Evil";
        if (own.role === "Oracle" && ["Seer", "Phantom"].includes(player.role!)) expected = "Possible Seer";
        expect(view.players[i].hint).toBe(expected);
      }
    }
    await guest.reload();
    await Promise.all(screens.map(async screen => {
      await expect(screen.getByRole("heading", { name: "Game complete" })).toBeVisible({ timeout: 10000 });
      await expect(screen.locator(".phase-finished h1")).toHaveText(result.winner === "good" ? "Good prevails" : "Evil prevails");
      await expect(screen.locator(".phase-finished")).toContainText(result.reason!);
      for (const [i, player] of result.players.entries()) {
        await expect(screen.locator(".seat-list .seat-note").nth(i)).toContainText(player.role!);
      }
    }));
    expect(errors).toEqual([]);
  } finally {
    await guest.close();
  }
});

for (const theme of themes) test(`eight players join by room code and agree on a full game with no bots – ${theme}`, async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  const pages: Page[] = [];
  try {
    for (let seat = 0; seat < 8; seat++) {
      pages.push(await browser.newPage({viewport: {width: 390, height: 844}}));
    }
    const result = await playEight(pages, baseURL!, endpoint, theme, true);
    expect(result).toMatchObject({theme, seats:8, bots:0, approvals:24, passes:11, teams:3, guesses:1});
  } finally {
    await Promise.all(pages.map(page => page.close()));
  }
});

test("SMS sign-in preview needs fresh consent, clears input and never sends it", async ({ page }) => {
  const attempts: string[] = [];
  await page.goto("/sms?sms=enabled");
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(policy).toHaveAttribute("content", /connect-src 'none'; form-action 'none'/);
  const number = page.getByRole("textbox", { name: "US mobile number" });
  const consent = page.getByRole("checkbox");
  const submit = page.getByRole("button", { name: "Send code" });
  await expect(consent).not.toBeChecked();
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "SMS Terms" })).toHaveAttribute("href", "/sms-terms");
  await page.route("**/*", route => { attempts.push(route.request().method()); return route.abort(); });
  await number.fill("123");
  await consent.check();
  await submit.click();
  await expect(number).toBeVisible();
  await number.fill("2025550136");
  await expect(consent).not.toBeChecked();
  await submit.click();
  await expect(page.getByRole("status")).toBeHidden();
  await consent.check();
  await submit.click();
  await expect(page.getByRole("status")).toContainText("No text was sent");
  await expect(page.locator("#mobile")).toHaveValue("");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(number).toBeFocused();
  await expect(consent).not.toBeChecked();
  expect(attempts).toEqual([]);
});

test("SMS policies can be read without scripts or a signed-in session", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
    await expect(page.locator("main")).toContainText("marketing purposes");
    await page.getByRole("link", { name: "SMS Terms" }).click();
    await expect(page.getByRole("heading", { name: "SMS Terms" })).toBeVisible();
    await expect(page.locator("strong", { hasText: "Reply STOP" })).toBeVisible();
    await expect(page.locator("strong", { hasText: "Reply HELP" })).toBeVisible();
    await page.getByRole("link", { name: "SMS sign-in" }).click();
    await expect(page.locator("[type=submit]")).toBeDisabled();
  } finally {
    await context.close();
  }
});
