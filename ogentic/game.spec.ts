import {test,expect,type Page} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {playEight} from "./eight";

const endpoint="http://127.0.0.1:4318/command";
async function host(page:Page){
  await page.goto("/");
  await page.getByTestId("player-name").fill("Indigo");
  await page.getByTestId("create-room").click();
  await expect(page).toHaveURL(/\/game\/[A-Z0-9]+/);
  await expect(page.getByTestId("start-game")).toBeVisible();
  const code = page.url().split("/").at(-1)!;
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  await expect(page.getByTestId("room-code")).toHaveText(code);
  return code;
}
test("a second identity joins by code, resumes, and cannot start for the host",async ({browser,page})=>{
  const code=await host(page);
  const guest=await browser.newPage({viewport:{width:390,height:844}});
  try {
    await guest.goto("/");
    await guest.getByTestId("player-name").fill("Saffron");
    const field = guest.getByTestId("invitation-code");
    await field.fill("BAD");
    await field.press("Enter");
    await expect(guest.getByRole("alert")).toContainText("Check the room code");
    await field.fill(code.slice(0,3).toLowerCase() + " " + code.slice(3).toLowerCase());
    await field.press("Enter");
    await expect(guest).toHaveURL(page.url());
    await guest.reload();
    await expect(guest.getByText("Indigo",{exact:true}).first()).toBeVisible();
    await expect(guest.getByTestId("start-game")).toHaveCount(0);
    await expect(page.getByText("Saffron",{exact:true}).first()).toBeVisible();
    expect(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByTestId("start-game").click();
    await expect(guest.getByRole("button",{name:"Approve leader"})).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole("button",{name:"Approve leader"})).toBeVisible();
  } finally {await guest.close();}
});
test("5 isolated identities vote concurrently, with duplicate submission and no secret leakage",async({request})=>{
  const ids=Array.from({length:5},()=>randomUUID());
  const send=async(i:number,body:object,ok=true)=>{
    const r=await request.post(endpoint,{headers:{Authorization:"Bearer "+ids[i]},data:{id:randomUUID(),...body}});
    expect(r.ok(),await r.text()).toBe(ok);
    return r.json();
  };
  const {code}=await send(0,{type:"create",name:"Host"});
  await send(1,{type:"view",code},false);
  for(let i=1;i<5;i++)await send(i,{type:"join",code,name:"Seat "+i});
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

test("solo game finishes from the mobile table using only player controls", async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",res=>{if(res.status()>=400)errors.push(res.status()+" "+res.url());});
  await host(page);
  const click=async(name:string)=>{
    const next=page.waitForResponse(r=>r.url()===endpoint && r.request().method()==="POST" && r.request().postDataJSON()?.type!=="view");
    await page.getByRole("button",{name,exact:true}).click();
    const response=await next;
    expect(response.ok(),await response.text()).toBeTruthy();
    return response.json();
  };
  await page.getByLabel("Assassin mode").selectOption("double");
  await click("Save settings");
  let state=await click("Start game");
  expect(state.players.filter((p:{bot:boolean})=>p.bot)).toHaveLength(4);
  expect(state.mode).toBe("double");
  for(let step=0;step<65 && state.phase!=="finished";step++){
    if(step===1)await page.reload();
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
  expect(state.players.every((p:{role:string})=>p.role)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({path:"test-results/solo-result.png",fullPage:true});
});

test("two browser identities and three bots finish a full match with the same reveal", async ({ browser, page, request }) => {
  const code = await host(page);
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const screens = [page, guest];
  const errors: string[] = [];
  for (const screen of screens) screen.on("pageerror", error => errors.push(error.message));
  try {
    await guest.goto("/");
    await guest.getByTestId("player-name").fill("Saffron");
    await guest.getByTestId("invitation-code").fill(code);
    await guest.getByTestId("join-room").click();
    await expect(guest).toHaveURL(page.url());
    await expect(page.getByText("Saffron", { exact: true }).first()).toBeVisible();

    // Reserve the Assassin for the finale so every deal plays at least three missions.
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

test("eight players join by room code and agree on a full game with no bots", async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  const pages: Page[] = [];
  try {
    for (let seat = 0; seat < 8; seat++) {
      pages.push(await browser.newPage({viewport: {width: 390, height: 844}}));
    }
    const result = await playEight(pages, baseURL!, endpoint);
    expect(result).toMatchObject({seats:8, bots:0, approvals:24, passes:11, teams:3, guesses:1});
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
