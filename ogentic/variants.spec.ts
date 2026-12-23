import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { chooseTheme } from "./eight";
import { ports } from "./ports";
import defaults from "../preview/variant-defaults.json";
import classic from "../preview/variant-classic.json";
import type { View } from "../preview/game";

const endpoint = ports(4417).apiOrigin + "/command";
test.use({ viewport: {width: 360, height: 800} });

async function openRoom(page: Page, request: APIRequestContext) {
  await page.goto("/");
  await page.getByTestId("create-room").click();
  await page.getByTestId("player-name").fill("Robin");
  await page.getByTestId("confirm-name").click();
  await expect(page.getByTestId("edit-name")).toBeVisible();
  const code = await page.getByTestId("room-code").innerText();
  const ids = [await page.evaluate(() => localStorage.getItem("gambit-test-seat")!), ...Array.from({length:7}, () => randomUUID())];
  const send = (i:number, action:object) => request.post(endpoint, {
    headers:{Authorization:"Bearer " + ids[i]}, data:{id:randomUUID(),code,...action},
  });
  async function play(i:number, action:object):Promise<View> {
    const response = await send(i,action);
    if (!response.ok()) throw new Error(await response.text());
    return response.json();
  }
  async function fill(n:number) {
    for (let i=1; i<n; i++) {
      const guest = await play(i,{type:"join",guest:true});
      expect(guest.variant).not.toHaveProperty("roles");
      await play(i,{type:"confirm",revision:guest.revision,name:"Guest "+i});
    }
  }
  const read = (i:number) => play(i,{type:"view"});
  return {send, play, read, fill, ids};
}

// Loopback only. Use each player’s own options, without consulting private
// state or arranging the deal. Test the normal command path through reveal.
async function finish(page: Page, table: Pick<Awaited<ReturnType<typeof openRoom>>,"play"|"read">, n:number) {
  for (let step=0; step<2000; step++) {
    const views = await Promise.all(Array.from({length:n},(_,seat)=>table.read(seat)));
    const {phase, winner, reason} = views[0];
    if (phase === "finished") {
      expect(winner).toBeTruthy();
      const labels = views.map(v=>v.variantView!.character?.name ?? v.variantView!.role);
      for (const view of views) {
        expect(view.winner).toBe(winner);
        expect(view.variantView!.players.map(p=>p.roleName ?? p.role)).toEqual(labels);
        expect(view.reason).toBe(reason);
        expect(view.actions).toEqual([]);
        expect(view.variantView!.players.every(p => !!p.role && !("hand" in p))).toBe(true);
      }
      await page.reload();
      await expect(page.getByRole("heading",{name:"Game complete"})).toBeVisible();
      const roster = page.locator(".roster .seat-note");
      for (const [seat, label] of labels.entries()) await expect(roster.nth(seat)).toContainText(label);
      await fits(page);
      return;
    }
    const pending = views.filter(v => v.actions.includes("respond"));
    expect(pending.length).toBeGreaterThan(0);
    // The first player to nominate or second settles that step for everyone.
    const open = /^(Nominate a player|Second the nomination)/.test(pending[0].variantView!.prompt);
    await Promise.all((open ? pending.slice(0,1) : pending).map(v => {
      const {options, wave} = v.variantView!;
      return table.play(v.me,{type:"respond",revision:v.revision,wave,choice:v.variant!.rules ? (step*7+v.me*3)%options.length : Math.max(0,options.indexOf("Yes"))});
    }));
  }
  throw Error("The setup failed to reach a result.");
}

async function fits(page:Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("import a classic guide setup and race seven guests against a mobile host and a retry", async ({page, request}, info) => {
  const {send,play,read,fill,ids} = await openRoom(page, request);
  const save = page.getByRole("button",{name:"Save settings"});
  const setup = page.getByTestId("game-setup");
  await setup.selectOption("mission");
  await page.getByText("Import or edit setup").click();
  const json = page.getByTestId("setup-json");
  await json.fill("{");
  await expect(save).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("complete setup");
  await json.fill(JSON.stringify({config:{...classic.mission,title:"Night shift"},n:8}));
  await expect(page.getByLabel("Table size")).toHaveValue("8");
  await expect(page.getByTestId("ruleset")).toHaveValue("0");
  await page.getByLabel("Round limit").fill("3");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link",{name:"Export setup"}).click(),
  ]);
  const path = await download.path();
  const wrapper = JSON.parse(await readFile(path, "utf8"));
  expect(wrapper).toEqual({config:{...classic.mission,title:"Night shift",limit:3},n:8});
  await setup.selectOption("classic");
  await page.locator("input[type=file]").setInputFiles(path);
  await expect(page.getByLabel("Round limit")).toHaveValue("3");
  await fits(page);
  await save.click();
  await expect.poll(async () => (await read(0)).variant?.title).toBe("Night shift");
  await expect(page.getByTestId("start-game")).toBeDisabled();
  const lobby = await read(0);
  expect(lobby.variant).toMatchObject({title:"Night shift",mode:"mission",limit:3});
  expect((await send(0,{type:"start",revision:lobby.revision})).ok()).toBe(false);
  await fill(8);
  await page.reload();
  await expect(setup).toHaveValue("mission");
  await expect(page.getByLabel("Round limit")).toHaveValue("3");
  await expect(page.getByTestId("start-game")).toBeEnabled();
  await page.screenshot({path:info.outputPath("lobby.png"),fullPage:true});
  await page.getByTestId("start-game").click();
  await expect(page.getByTestId("variant-phase")).toHaveText("council");
  await expect(page.getByTestId("action-clock")).toBeVisible();
  await expect(page.getByTestId("variant-role")).toBeHidden();
  await page.getByText("Your role and clues").click();
  await expect(page.getByTestId("variant-role")).toBeVisible();
  await fits(page);
  await page.screenshot({path:info.outputPath("council.png"),fullPage:true});
  const initial = await Promise.all(ids.map((_,i) => read(i)));
  const {revision,deadline} = initial[0];
  const wave = initial[0].variantView!.wave;
  for (const [i, view] of initial.entries()) {
    expect(view.me).toBe(i);
    expect(view.variantView?.wave).toBe(wave);
    expect(view.deadline).toBe(deadline);
    expect(view.actions).toEqual(["respond"]);
    expect(view.players.every(p => !p.bot && !p.role)).toBe(true);
    expect(view.variantView!.players.every(p => !p.role && !("hand" in p))).toBe(true);
  }
  const vote = {id:randomUUID(),type:"respond",wave,revision,choice:1};
  await Promise.all([play(1,vote),play(1,vote)]);
  const voted = await read(0);
  expect(voted.revision).toBe(revision+1);
  expect(voted.deadline).toBe(deadline);
  expect(voted.variantView).toEqual(initial[0].variantView);
  await page.reload();
  await expect(page.getByTestId("variant-choice").first()).toBeVisible();
  expect((await read(0)).deadline).toBe(deadline);
  const hostVote = page.getByRole("button",{name:"Yes",exact:true}).click();
  await Promise.all([hostVote,...ids.slice(2).map((_,i)=> play(i+2,{...vote,id:randomUUID()}))]);
  const next = await read(0);
  expect(next.revision).toBe(revision+8);
  expect(next.variantView!.wave).toBeGreaterThan(wave);
  expect((await send(1,{...vote,id:randomUUID()})).status()).toBe(409);
  await page.getByTestId("leave-game").click();
  await page.getByTestId("confirm-leave").click();
  await page.getByTestId("rejoin-game").click();
  await expect(page.getByTestId("variant-table")).toBeVisible();
  expect((await read(0)).variantView!.role).toBe(initial[0].variantView!.role);
  await finish(page,{read,play},8);
});

for (const rules of [1,0]) for (const [index, mode] of (["marshal","hunt","hearing","election"] as const).entries()) {
  const theme = (["spy","bay","orbit","court"] as const)[index];
  test(`play the ${rules ? "reference" : "classic"} ${mode} setup on mobile in ${theme}`, async ({page,request},info) => {
    const {fill,read,play} = await openRoom(page,request);
    await chooseTheme(page,theme);
    await page.getByTestId("game-setup").selectOption(mode);
    await expect(page.getByTestId("ruleset")).toHaveValue("1");
    await page.getByTestId("ruleset").selectOption(String(rules));
    await page.getByLabel("Table size").selectOption("8");
    if (rules && (mode === "marshal" || mode === "hearing")) {
      await page.locator(".character-lineup summary").click();
      await expect(page.getByLabel("Team sizes")).toHaveText("Sides dealt in secret");
    }
    await fits(page);
    const save = page.getByRole("button",{name:"Save settings"});
    await save.click();
    await expect.poll(async () => (await read(0)).variant?.mode).toBe(mode);
    await fill(8);
    await page.reload();
    await expect(page.getByTestId("ruleset")).toHaveValue(String(rules));
    await fits(page);
    await page.getByTestId("start-game").click();
    await expect(page.getByTestId("variant-phase")).toBeVisible();
    await fits(page);
    await page.screenshot({path:info.outputPath(mode+".png"),fullPage:true});
    const players = await Promise.all(Array.from({length:8}, (_,i)=>read(i)));
    // BANG! and Salem characters are public. Identities and trial cards are not.
    const open = !!rules && (mode === "marshal" || mode === "hearing");
    for (const v of players) {
      expect(v.variant?.mode).toBe(mode);
      expect(v.variant?.rules ?? 0).toBe(rules);
      expect(v.theme).toBe(theme);
      const table = v.variantView!;
      expect(table.character?.id).toBe(table.role);
      expect(table.players.every(p=>!("character" in p || "side" in p || "hand" in p || "trials" in p))).toBe(true);
      expect(table.players.every(p=>("role" in p) === open && ("roleName" in p) === open)).toBe(true);
      const known = table.players.filter(p=>p.identity);
      expect(known.map(p=>p.identity)).toEqual(rules && mode === "marshal" ? ["marshal"] : []);
      if (mode === "marshal") {
        const {hand,log,publicLog,role} = table;
        expect(hand.length).toBeGreaterThan(0);
        if (!rules) {
          expect(publicLog?.some(line => line.includes(" drew "))).toBe(false);
          const draws = log.filter(line => line.includes(" drew "));
          expect(draws.every(line => line.includes(v.players[v.me].name + " drew "))).toBe(true);
          if (role === "renegade") expect(table).not.toHaveProperty("protected");
        }
      }
      if (rules && mode === "hearing") {
        expect(table.trials).toHaveLength(4);
        expect(table.trials!.every(t=>!t.revealed)).toBe(true);
      }
    }
    if (rules && mode === "marshal") {
      const dealt = players.map(v=>v.variantView!.identity).sort();
      expect(dealt).toEqual(["deputy","deputy","marshal","outlaw","outlaw","outlaw","renegade","renegade"]);
    }
    const answers = players.filter(v => v.actions.includes("respond"));
    expect(answers.length).toBeGreaterThan(0);
    await Promise.all(answers.map(v => play(v.me,{type:"respond",revision:v.revision,wave:v.variantView!.wave,choice:0})));
    expect((await read(0)).revision).toBe(players[0].revision+answers.length);
    await finish(page,{read,play},8);
    await page.screenshot({path:info.outputPath(mode+"-end.png"),fullPage:true});
  });
}

test("the reference captain names a full crew before anyone votes", async ({page,request},info) => {
  const {fill,read,play} = await openRoom(page,request);
  await page.getByTestId("game-setup").selectOption("mission");
  await page.getByLabel("Table size").selectOption("8");
  await page.getByRole("button",{name:"Save settings"}).click();
  await expect.poll(async () => (await read(0)).variant?.rules).toBe(1);
  await fill(8);
  await page.reload();
  await page.getByTestId("start-game").click();
  await expect(page.getByTestId("variant-phase")).toBeVisible();
  let captain = -1;
  for (let step=0; step<8; step++) {
    const views = await Promise.all(Array.from({length:8},(_,i)=>read(i)));
    const pending = views.filter(v=>v.actions.includes("respond"));
    if (pending.length > 1) {
      expect(pending).toHaveLength(8);
      const {crew,crewSize} = views[0].variantView!.table!;
      expect(crew).toHaveLength(crewSize!);
      for (const v of views) {
        expect(v.variantView!.table!.crew).toEqual(crew);
        expect(v.variantView!.players.every(p=>!p.role)).toBe(true);
      }
      await page.screenshot({path:info.outputPath("crew-vote.png"),fullPage:true});
      return finish(page,{read,play},8);
    }
    expect(pending).toHaveLength(1);
    if (captain < 0) captain = pending[0].me;
    expect(pending[0].me).toBe(captain);
    await play(captain,{type:"respond",revision:pending[0].revision,wave:pending[0].variantView!.wave,choice:0});
  }
  throw Error("The crew never reached a vote.");
});

test("the reference Changeling chooses a spare role while the table sleeps", async ({page,request},info) => {
  const {fill,read,play} = await openRoom(page,request);
  await page.getByTestId("game-setup").selectOption("hunt");
  await page.getByLabel("Table size").selectOption("8");
  await page.getByTestId("edition").selectOption("millers");
  await page.locator(".character-lineup summary").click();
  for (const [slot, role] of [[1,"hedge-witch"],[2,"cupid"],[6,"wolf"],[7,"wolf"],[3,"changeling"]] as const) {
    await page.getByTestId("role-slot-"+slot).click();
    await page.getByTestId("slot-character").selectOption(role);
  }
  await expect(page.getByTestId("character-rule")).toContainText("two cards are set aside");
  await expect(page.locator(".character-editor [role=alert]")).toHaveCount(0);
  await fits(page);
  await page.screenshot({path:info.outputPath("night-roles.png"),fullPage:true});
  await page.getByRole("button",{name:"Save settings"}).click();
  await expect.poll(async () => (await read(0)).variant?.edition).toBe("millers");
  await fill(8);
  await page.reload();
  await page.getByTestId("start-game").click();
  await expect(page.getByTestId("variant-phase")).toBeVisible();
  const views = await Promise.all(Array.from({length:8},(_,i)=>read(i)));
  // Everyone answers. Only a dealt Changeling learns the spare roles.
  expect(views.every(v=>v.actions.includes("respond"))).toBe(true);
  for (const v of views) {
    const {role,log,options} = v.variantView!;
    expect(log.some(line=>line.includes("spare roles"))).toBe(role === "changeling");
    if (role !== "changeling") expect(options).toEqual(["Keep them closed"]);
    expect(log.some(line=>line.includes("Known Evil"))).toBe(false);
    expect(JSON.stringify(v.variantView!.table ?? {})).not.toContain("spare");
  }
  await page.screenshot({path:info.outputPath("swap.png"),fullPage:true});
  await finish(page,{read,play},8);
});

test("reference Werewolf lets the first nomination interrupt the day", async ({page,request},info) => {
  const {fill,read,play,send} = await openRoom(page,request);
  await page.getByTestId("game-setup").selectOption("hunt");
  await page.getByLabel("Table size").selectOption("8");
  await page.getByText("Wolves recruit a Minion").click();
  await page.getByText("Everyone nominates at once").click();
  await page.getByTestId("edition").selectOption("millers");
  await expect(page.getByText("Everyone nominates at once")).toHaveCount(0);
  await page.getByTestId("edition").selectOption("ultimate");
  await page.getByText("Wolves recruit a Minion").click();
  await fits(page);
  await page.screenshot({path:info.outputPath("modules.png"),fullPage:true});
  await page.getByRole("button",{name:"Save settings"}).click();
  await expect.poll(async () => (await read(0)).variant).toMatchObject({mode:"hunt",options:["recruit"]});
  await fill(8);
  await page.reload();
  await page.getByTestId("start-game").click();
  await expect(page.getByTestId("variant-phase")).toBeVisible();
  const all = () => Promise.all(Array.from({length:8},(_,i)=>read(i)));
  let views = await all();
  for (let step=0; step<30 && !views[0].variantView!.prompt.startsWith("Nominate"); step++) {
    await Promise.all(views.filter(v=>v.actions.includes("respond")).map(v =>
      play(v.me,{type:"respond",revision:v.revision,wave:v.variantView!.wave,choice:0})));
    views = await all();
  }
  expect(views.every(v=>v.variantView!.options[0] === "Nominate nobody")).toBe(true);
  const name = (v:View, choice:number) => ({type:"respond",revision:v.revision,wave:v.variantView!.wave,choice});
  await play(3,name(views[3],2));
  expect((await send(5,name(views[5],2))).status()).toBe(409);
  views = await all();
  expect(views[3].actions).toEqual([]);
  await page.reload();
  await expect(page.getByText("Second the nomination of Guest 1?")).toBeVisible();
  await expect(page.getByTestId("variant-choice")).toHaveText(["Do not second","Second against Guest 1"]);
  await fits(page);
  await page.screenshot({path:info.outputPath("nomination.png"),fullPage:true});
  await finish(page,{read,play},8);
});

test("adaptive catalog is host-only, preserves the draft and resolves private character rules", async ({page,request},info) => {
  const {play, read, send, fill} = await openRoom(page, request);
  const starter = await read(0);
  const previewCommand = {type:"inspectCatalog", size:8, variant:defaults.mission};
  const expected = await send(0,previewCommand);
  expect(expected.ok()).toBe(true);
  const resolved = await expected.json();
  expect(resolved.defaults).toHaveLength(8);
  expect(resolved.characters.length).toBeGreaterThanOrEqual(100);
  expect(new Set(resolved.characters.map((c:{id:string})=>c.id)).size).toBe(resolved.characters.length);
  expect(resolved).not.toHaveProperty("players");
  expect((await read(0)).revision).toBe(starter.revision);
  expect((await send(1,previewCommand)).ok()).toBe(false);
  const setup = page.getByTestId("game-setup");
  await setup.selectOption("mission");
  await page.getByLabel("Table size").selectOption("8");
  const toggle = page.locator(".character-lineup summary");
  await toggle.click();
  const character = page.getByTestId("slot-character");
  const rule = page.getByTestId("character-rule");
  await expect(character.locator("option")).toHaveCount(resolved.characters.length);
  await page.getByTestId("role-slot-2").click();
  await page.getByLabel("Find a role").fill("Charmer");
  await character.selectOption("charmer");
  const side = page.getByTestId("slot-side");
  await side.selectOption("evil");
  await expect(rule).toContainText("Objective");
  await expect(page.getByTestId("role-slot-2")).toContainText("Evil");
  await page.getByTestId("role-slot-3").click();
  await page.getByLabel("Alignment").selectOption("good");
  await character.selectOption("oathkeeper");
  await expect(rule).toBeVisible();
  await fits(page);
  await page.screenshot({path:info.outputPath("characters.png"),fullPage:true});
  await setup.selectOption("hunt");
  await setup.selectOption("mission");
  await toggle.click();
  await expect(page.getByTestId("role-slot-2")).toContainText("Charmer");
  await expect(page.getByTestId("role-slot-3")).toContainText("Oathkeeper");
  await page.getByText("Import or edit setup").click();
  const config = JSON.parse(await page.getByTestId("setup-json").inputValue());
  expect(config.sides.charmer).toEqual("evil");
  expect(config.roles).toHaveLength(8);
  const finalDraft = await (await send(0,{...previewCommand,variant:config})).json();
  expect(finalDraft.conflict).toBeNull();
  const save = page.getByRole("button",{name:"Save settings"});
  await save.click();
  await expect.poll(async () => (await read(0)).variant).toEqual(config);
  await fill(8);
  expect((await send(1,previewCommand)).ok()).toBe(false);
  const guest = await read(1);
  expect(guest.variant).not.toHaveProperty("sides");
  expect(guest.variant).not.toHaveProperty("roles");
  await page.reload();
  await page.getByTestId("start-game").click();
  await expect(page.getByTestId("variant-phase")).toBeVisible();
  expect((await send(0,previewCommand)).ok()).toBe(false);
  const views = await Promise.all(Array.from({length:8},(_,i)=>read(i)));
  const deals = views.map(v=>v.variantView!.role);
  expect(deals.sort()).toEqual([...config.roles].sort());
  for(const view of views){
    const current = view.variantView!;
    expect(current.character?.id).toEqual(current.role);
    const expectedCard = finalDraft.characters.find((c:{id:string})=>c.id===current.role);
    expect(current.character?.ability).toEqual(expectedCard.ability);
    expect(current.character?.objective).toEqual(expectedCard.objective);
    if (current.role==="charmer") expect(current.side).toBe("evil");
    expect(current.players.every(p=>!("character" in p || "roleName" in p || "side" in p || "role" in p || "hand" in p))).toBe(true);
    expect(view.variant).not.toHaveProperty("sides");
    expect(view.variant).not.toHaveProperty("roles");
    expect(view).not.toHaveProperty("characters");
  }
  await expect(rule).toBeHidden();
  await page.getByText("Your role and clues").click();
  await expect(page.getByTestId("variant-role")).toHaveText(views[0].variantView!.character!.name);
  await expect(rule).toContainText(views[0].variantView!.character!.ability);
  await fits(page);
  await finish(page,{play,read},8);
});


test("old setup upgrades on request and the host can repair an invalid custom lineup", async ({page,request})=>{
  const {read,send} = await openRoom(page,request);
  await page.getByText("Import or edit setup").click();
  const legacy = {...classic.election,catalog:undefined};
  const source = page.getByTestId("setup-json");
  await source.fill(JSON.stringify({config:legacy,n:8}));
  await expect(page.locator(".character-lineup")).toHaveCount(0);
  await page.getByRole("button",{name:"Use adaptive characters"}).click();
  await page.locator(".character-lineup summary").click();
  await page.getByTestId("role-slot-0").click();
  const dropdown = page.getByTestId("slot-character");
  await dropdown.selectOption("usurper");
  await expect(page.locator(".character-editor [role=alert]")).toContainText("only be dealt once");
  const save = page.getByRole("button",{name:"Save settings"});
  await expect(save).toBeDisabled();
  const invalid = JSON.parse(await source.inputValue());
  const before = await read(0);
  expect((await send(0,{type:"settings",variant:invalid,size:8,revision:before.revision})).ok()).toBe(false);
  expect((await read(0)).revision).toBe(before.revision);
  await dropdown.selectOption("medic");
  await expect(page.getByTestId("character-rule")).toContainText("Wounds");
  await expect(save).toBeDisabled();
  await page.getByRole("combobox",{name:"Wounds"}).selectOption("on");
  await expect(page.getByTestId("character-rule")).toBeVisible();
  await expect(page.locator(".character-editor [role=alert]")).toHaveCount(0);
  await expect(save).toBeEnabled();
  await dropdown.selectOption("charmer");
  await expect(page.getByTestId("character-rule")).toContainText("Open orders");
  await page.getByLabel("Table size").selectOption("9");
  await page.getByRole("button",{name:"Fill open slots"}).click();
  await expect(page.getByTestId("role-slot-0")).toContainText("Charmer");
  await expect(page.getByTestId("role-slot-8")).toBeVisible();
  await expect(page.locator(".character-editor [role=alert]")).toHaveCount(0);
  const edited = JSON.parse(await source.inputValue());
  expect(edited.roles).toHaveLength(9);
  await page.getByRole("button",{name:"Save settings"}).click();
  await expect.poll(async ()=>(await read(0)).variant).toEqual(edited);
});
