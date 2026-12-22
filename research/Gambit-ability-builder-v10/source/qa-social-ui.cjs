// Offline simulator checks. Compare the bundled UI's aggregates with replayed games.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {gTrace}=require('./engine-check.cjs');

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const p=await browser.newPage({viewport:{width:1080,height:850},offline:true});
   p.setDefaultTimeout(8000);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const go=a=>p.click('[data-gs="'+a+'"]');
   const latest=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('gambit.replays.v2'))[0]);
   const model=p.getByRole('combobox',{name:'Player reasoning'});
   const games=32;
   await p.goto(pathToFileURL(resolve(process.env.GUIDE||'dist/gambit-characters.html')).href+'#builder');
   await p.click('#b-simulate');
   assert.equal(await model.inputValue(),'adaptive');
   assert.match(await p.innerText('#gs-reasoning'),/bluff/i);
   assert.match(await p.innerText('#gs-reasoning'),/score.*known allies.*Assassin.*Random/i);
   assert.deepEqual(await model.locator('option').allTextContents(),['Adaptive (v8)','Adaptive (v7)','Classic (v3)']);
   await p.fill('#sim-count',String(games));
   await p.fill('#sim-seed','20001');
   await p.uncheck('#gs-compare');
   await go('go');
   await p.waitForSelector('.gs-behavior');
   assert.match(await p.textContent('.gs-report'),/Fail votes at Good’s match point/);
   const averages=(await p.locator('.gs-behavior dd').allTextContents()).map(Number);
   assert.equal(averages.length,4);
   assert.ok(averages.every(v=>v>0));
   assert.ok(averages[0]>=averages[1]);
   await p.setViewportSize({width:320,height:660});
   assert.ok(await p.locator('.gs-behavior').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
   await p.setViewportSize({width:1080,height:850});
   await go('example');
   await go('save');
   const {setup}=await latest();
   assert.equal(setup.cfg.social,true);
   assert.equal(setup.cfg.tactics,true);
   const currentLog=await p.textContent('.gs-logbook');
   const snapshot=gTrace(setup).events;
   const log=()=>p.locator('.gs-log').allTextContents();
   const perspective=p.getByRole('combobox',{name:'Event log perspective'});
   await perspective.selectOption('public');
   assert.deepEqual(await log(),snapshot.filter(e=>e.to==='table').map(e=>'Table '+e.text));
   // Include shared deliveries such as Tracker. The other recipient's name
   // must never appear in the private event's destination label.
   const shared=snapshot.filter(e=>Array.isArray(e.to)&&e.to.length>1).flatMap(e=>e.to);
   for(const i of new Set([0,5,...shared])){
     await perspective.selectOption(String(i));
     assert.deepEqual(await log(),snapshot.filter(e=>e.to==='table'||Array.isArray(e.to)&&e.to.includes(i))
       .map(e=>(e.to==='table'?'Table':'Private')+' '+e.text));
   }
   const keys=['socialClaims','socialBluffs','socialUpdates','socialRevisions'];
   const totals=keys.map(()=>0);
   let adaptiveWins=0,v7Wins=0;
   for(let i=0;i<games;i++){
     const seed=(setup.seed+Math.imul(i,0x9e3779b9))>>>0;
     const {game}=gTrace({...setup,seed});
     adaptiveWins+=Number(game.winner==='good');
     v7Wins+=Number(gTrace({...setup,cfg:{...setup.cfg,tactics:false},seed}).game.winner==='good');
     keys.forEach((key,j)=>totals[j]+=game.measures[key]||0);
   }
   assert.deepEqual(averages,totals.map(x=>+(x/games).toFixed(2)));
   await go('home');
   await model.selectOption('v7');
   assert.match(await p.innerText('#gs-reasoning'),/earlier sabotage/);
   await go('go');
   await p.waitForSelector('.gs-compare');
   assert.match(await p.textContent('.gs-compare'),/Adaptive \(v8\)/);
   assert.match(await p.textContent('.gs-report .gs-stamp'),/Adaptive \(v7\)/);
   assert.doesNotMatch(await p.textContent('.gs-report'),/Fail votes at Good’s match point/);
   const goodWins=async()=>parseInt(await p.locator('.gs-scores small').first().textContent(),10);
   assert.equal(await goodWins(),v7Wins);
   await go('swap');
   assert.match(await p.textContent('.gs-compare'),/Adaptive \(v7\)/);
   assert.match(await p.textContent('.gs-report .gs-stamp'),/Adaptive \(v8\)/);
   assert.equal(await goodWins(),adaptiveWins);
   assert.equal(parseFloat(await p.textContent('.gs-compare b')),+((adaptiveWins-v7Wins)*100/games).toFixed(1));
   await go('swap');
   await go('example');
   const previousLog=await p.textContent('.gs-logbook');
   await go('save');
   const {setup:prior}=await latest();
   assert.equal(prior.cfg.social,true);
   assert.equal(prior.cfg.tactics,false);
   await go('home');
   await model.selectOption('classic');
   assert.match(await p.innerText('#gs-reasoning'),/original/i);
   await go('go');
   await p.waitForSelector('.gs-compare');
   assert.match(await p.textContent('.gs-compare'),/Adaptive \(v7\)/);
   assert.match(await p.textContent('.gs-report .gs-stamp'),/Classic/);
   assert.equal(await p.locator('.gs-behavior').count(),0);
   await go('example');
   const legacyLog=await p.textContent('.gs-logbook');
   await go('save');
   const {setup:classic}=await latest();
   assert.equal(classic.cfg.social,false);
   assert.equal(classic.cfg.tactics,false);
   // Old saves have no tactics field. Remove recorded answers so the model
   // has to recreate the decisions and cannot simply play back the log.
   await p.evaluate(()=>{
     const k='gambit.replays.v2',saved=JSON.parse(localStorage.getItem(k));
     delete saved[0].setup.cfg.social;
     delete saved[0].setup.cfg.tactics;
     delete saved[1].setup.cfg.tactics;
     for (const replay of saved)replay.answers=[];
     localStorage.setItem(k,JSON.stringify(saved));
   });
   await p.reload();
   await p.click('#b-simulate');
   assert.equal(await model.inputValue(),'adaptive');
   for (const [index,label,expectedLog] of [[0,'Classic (v3)',legacyLog],[1,'Adaptive (v7)',previousLog],[2,'Adaptive (v8)',currentLog]]){
     await p.click('summary:text("Saved replays")');
     assert.ok((await p.locator('.gs-saved strong').nth(index).textContent()).includes(label));
     await go('load-'+index);
     assert.ok((await p.textContent('#sim-table')).includes(label));
     assert.equal(await p.textContent('.gs-logbook'),expectedLog);
     await go('rewind-0');
     await go('finish');
     assert.equal(await p.textContent('.gs-logbook'),expectedLog);
     await go('home');
     assert.equal(await model.inputValue(),'adaptive');
   }
   await go('tab-director');
   await model.selectOption('classic');
   await go('go');
   await go('save');
   assert.equal((await latest()).setup.cfg.social,false);
   await go('home');
   await go('tab-player');
   await model.selectOption('adaptive');
   await p.fill('#sim-seed','20001');
   await go('go');
   await go('finish');
   await go('save');
   const tape=await latest();
   assert.equal(tape.setup.cfg.social,true);
   assert.equal(tape.setup.cfg.tactics,true);
   assert.equal(await p.locator('.gs-history,.gs-behavior,.gs-report,#gs-perspective').count(),0);
   const all=gTrace(tape.setup,tape.answers).events;
   const visible=all.filter(e=>e.to==='table'||Array.isArray(e.to)&&e.to.includes(tape.seat));
   const labels=await p.locator('.gs-log').allTextContents();
   assert.ok(visible.length<all.length);
   assert.deepEqual(labels,visible.map(e=>(e.to==='table'?'Table':'Private')+' '+e.text));
   assert.deepEqual(errors,[]);
   console.log('Simulator reasoning selector, v8 and v7 batch comparisons, v3/v7/v8 replay and rewind, and private seat view passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack?.slice(0,1200));process.exitCode=1});
