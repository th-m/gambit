'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const local=path=>pathToFileURL(resolve(__dirname,path)).href;
const source=local(process.env.OLD_GUIDE||'../../Gambit-ability-builder-v8/gambit-characters.html');
const dest=local(process.env.GUIDE||'dist/gambit-characters.html')+'#formats';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const errors=[],dialogs=[];
 let approve=true;
 async function isolated(){
   const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1150,height:875}});
   const p=await ctx.newPage();
   p.setDefaultTimeout(6500);
   p.on('dialog',async d=>{dialogs.push(d.message());await (approve?d.accept():d.dismiss())});
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   return p;
 }
 const records=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage[k]])));
 const cmd=(p,c)=>p.locator('[data-vcmd="'+c+'"]').first().click();
 const sim=(p,c)=>p.locator('[data-gs="'+c+'"]').first().click();
 async function install(p,href){
   await p.evaluate(url=>{
     const link=document.createElement('a');
     link.id='qa-bookmark';link.href=url;link.textContent='Run export';
     link.style.cssText='position:fixed;top:0;left:0;background:white;color:black;z-index:100000';
     document.body.append(link);
   },href);
 }
 async function run(p){
   const seen=dialogs.length;
   await p.locator('#qa-bookmark').click();
   for(let i=0;i<100&&dialogs.length===seen;i++)await new Promise(res=>setTimeout(res,20));
   assert.equal(dialogs.length,seen+1);
   return dialogs.at(-1);
 }
 async function files(p){
   await p.waitForSelector('#v9[open]');await cmd(p,'tab:files');
   await p.locator('#v9 summary:has-text("Local data and backups")').click();
 }
 async function restore(p,backup){
   const choose=p.waitForEvent('filechooser');
   await cmd(p,'restore');
   await (await choose).setFiles({name:'gambit-legacy.json',mimeType:'application/json',buffer:backup});
 }
 try{
  const old=await isolated();
  await old.goto(local('../transfer.html'));
  const href=await old.getAttribute('#export','href');
  assert(href.startsWith('javascript:'));assert.equal(href,await old.inputValue('#address'));
  await old.setViewportSize({width:340,height:720});
  assert(await old.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await old.setViewportSize({width:1150,height:875});
  await old.goto(source);
  assert.deepEqual(await records(old),{});
  await install(old,href);
  assert.match(await run(old),/No saves/);
  await old.evaluate(()=>localStorage.setItem('gambit.actors.notes.1','{broken'));
  assert.match(await run(old),/invalid/);
  await old.evaluate(()=>localStorage.removeItem('gambit.actors.notes.1'));
  await old.click('#role-0');await old.fill('#note','Synthetic note • revised & ready');
  await old.click('#st-new');await old.fill('#st-name','Transfer test seat');
  await old.click('#st-test');
  await old.waitForSelector('#sim-dialog[open]');
  await old.locator('summary:has-text("Player strategies")').click();
  await old.selectOption('#gs-preset','aggressive');
  await old.fill('#sim-seed','12345');await sim(old,'tab-director');await sim(old,'go');
  await sim(old,'suggested');await sim(old,'finish');await sim(old,'save');
  const verdict=await old.locator('.gs-verdict').innerText();
  await old.click('#sim-close');
  await old.evaluate(()=>{
   localStorage.setItem('unrelated.private','never export this');
   localStorage.setItem('gambit.unlisted','another app');
   localStorage.setItem('gambit.winTarget.v1',JSON.stringify({good:54,style:'mixed'}));
  });
  const prior=await records(old),expected={...prior};
  delete expected['unrelated.private'];delete expected['gambit.unlisted'];
  const notes='gambit.actors.notes.1',chars='gambit.character.library.v3',games='gambit.practice.v3',replays='gambit.replays.v2';
  for(const k of [notes,chars,games,replays,'gambit.strategies.v2','gambit.winTarget.v1'])assert(expected[k],k);
  assert(Object.values(JSON.parse(expected[notes])).some(s=>s.includes('Synthetic note')));
  const role=JSON.parse(expected[chars]).entries[0];
  assert.equal(role.draft.name,'Transfer test seat');
  assert(JSON.parse(expected[games]).games[8].seats.some(p=>p.r===role.id));
  const downloads=[];old.on('download',d=>downloads.push(d));
  approve=false;assert.match(await run(old),/private copy/);approve=true;
  assert.equal(downloads.length,0);
  const wait=old.waitForEvent('download');
  assert.match(await run(old),/private copy/);
  const dl=await wait;
  const backup=fs.readFileSync(await dl.path());
  assert.equal(dl.suggestedFilename(),'gambit-legacy.json');
  assert.deepEqual(JSON.parse(backup),{type:'gambit-local-1',items:expected});
  assert.equal(downloads.length,1);
  assert.deepEqual(await records(old),prior);
  console.log('Export kept the original intact, excluded unrelated storage and honored cancellation.');
  const fresh=await isolated();
  await fresh.goto(dest);await files(fresh);
  assert.deepEqual(await records(fresh),{});
  const reload=fresh.waitForEvent('load');
  await restore(fresh,backup);await reload;
  assert.match(dialogs.at(-1),/Restore .* collections/);
  await fresh.waitForSelector('#v9[open]');
  assert.deepEqual(await records(fresh),expected);
  await fresh.keyboard.press('Escape');
  await fresh.waitForSelector('#v9[open]',{state:'hidden'});
  const visible=await fresh.evaluate(()=>({names:roles.map(r=>r.name),notes,warning:document.querySelector('#st-library-warning').textContent}));
  assert(visible.names.includes('Transfer test seat'));assert.deepEqual(visible.notes,JSON.parse(expected[notes]));assert.equal(visible.warning,'');
  assert.match(await fresh.locator('#b-teams').innerText(),/Transfer test seat/);
  await fresh.click('#b-simulate');assert.equal(await fresh.inputValue('#gs-preset'),'aggressive');await fresh.locator('summary:has-text("Saved replays")').click();await sim(fresh,'load-0');
  assert.equal(await fresh.locator('.gs-verdict').innerText(),verdict);
  console.log('Destination restored synthetic notes, a custom character, the exact lineup, strategy and the same replay verdict.');
  const existing=await isolated();
  await existing.goto(dest);
  const preserved=JSON.stringify({oracle:'v9 preexisting note'});
  await existing.evaluate(([k,v])=>localStorage.setItem(k,v),[notes,preserved]);
  await files(existing);
  approve=false;
  const cancel=existing.waitForEvent('dialog');await restore(existing,backup);await cancel;
  assert.deepEqual(await records(existing),{[notes]:preserved});
  approve=true;
  const again=existing.waitForEvent('load');await restore(existing,backup);await again;
  await files(existing);
  assert.deepEqual(await records(existing),{...expected,[notes]:preserved});
  await restore(existing,backup);
  await existing.locator('#v9-foot').getByText(/No empty collections/).waitFor();
  assert.deepEqual(await records(existing),{...expected,[notes]:preserved});
  assert.deepEqual(errors,[]);
  console.log('Restore cancellation, collision handling and second import preserved existing data. No external requests.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600),e.stack?.split('\n').slice(-3));process.exitCode=1});

