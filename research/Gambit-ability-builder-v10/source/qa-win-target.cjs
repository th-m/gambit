'use strict';
// Verify the same offline file a player opens. Use a fresh, private test context.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {readFileSync,existsSync}=require('node:fs');
const {isDeepStrictEqual}=require('node:util');
const rates=require('./win-rates.json');
const lab=require('./v7-picker.json');
const htmlPath=resolve(process.env.GUIDE||'dist/gambit-characters.html');
const embedded=JSON.parse(readFileSync(htmlPath,'utf8').match(/const winStudy=(.*);/)[1]);
const results=[...rates.results,...lab.results].map(row=>({...row,wins:{...row.wins}}));
const mixed=embedded.results.some(row=>Object.hasOwn(row.wins,'mixed'));
assert.equal(results.length,161);
assert.equal(embedded.results.length,results.length);
const key=row=>row.size+'/'+row.preset;
if(mixed){
 assert.ok(existsSync(require('node:path').join(__dirname,'mixed-rates.json')),'Missing mixed seat study');
 const seventh=require('./mixed-rates.json');
 for(const name of ['count','seed','social','policy'])assert.equal(seventh[name],rates[name]);
 assert.deepEqual(seventh.results.map(key),results.map(key));
 seventh.results.forEach((row,i)=>{results[i].wins.mixed=row.wins.mixed});
}
const styles=Object.keys(results[0].wins);
assert.equal(styles.length,mixed?7:6);
const pct=n=>(100*n/rates.count).toFixed(2)+'%';
for(const [i,row] of results.entries()){
 const published=embedded.results[i];
 assert.equal(key(published),key(row));
 assert.deepEqual(published.wins,row.wins,key(row));
 if(row.config)assert.deepEqual(published.config,row.config,key(row));
}
const extra=require('./rulebook-lineups.json');
const file=pathToFileURL(htmlPath).href;
const {makeGame,roles}=require('./engine-check.cjs');
const asId=i=>Number.isInteger(i)?roles[i].id:i;
function setup(row){
 if(row.config)return row.config;
 const other=extra.find(r=>r.preset===row.preset);
 if(other)return other.config;
 const {seats,leaders,assassin,trialMode}=makeGame(row.size,row.preset,1);
 return JSON.parse(JSON.stringify({seats:seats.map(s=>({...s,r:asId(s.r),office:asId(s.office),extra:asId(s.extra),objective:asId(s.objective)})),
  leaders:{good:asId(leaders.good),evil:asId(leaders.evil)},assassin,trialMode}));
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const p=await browser.newPage({offline:true,viewport:{width:1260,height:900}});
   const errors=[];
   p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,400))});
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   p.setDefaultTimeout(6000);
   const value=sel=>p.inputValue(sel),click=sel=>p.click(sel);
   const selected=()=>value('#wt-list input:checked');
   const game=()=>p.evaluate(()=>{const o=JSON.parse(localStorage.getItem('gambit.practice.v3'));return o?.games[o.n]});
   const width=async w=>{
    await p.setViewportSize({width:w,height:830});
    await p.waitForFunction(()=>document.getElementById('builder').dataset.mode===(window.innerWidth<=960?'seats':'intel'));
    assert.ok(await p.locator('#b-win').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'overflow at '+w);
   };
   await p.goto(file+'#builder');
   await click('#b-win summary');
   assert.deepEqual((await p.locator('#wt-style option').evaluateAll(nodes=>nodes.map(el=>el.value))).sort(),[...styles].sort());
   const readConfig=async row=>{
     const {seats,leaders,trialMode,assassin,rules}=await game();
     const actual={seats,leaders,trialMode,assassin};
     if(rules)actual.rules=rules;
     assert.deepEqual(actual,setup(row),key(row));
     assert(await p.isEnabled('#b-simulate'),key(row));
   };
   const best=await selected();
   const distance=r=>Math.abs(r.wins.default-rates.count/2);
   const eight=results.filter(r=>r.size===8);
   assert.equal(distance(eight.find(r=>r.preset===best)),Math.min(...eight.map(distance)));
   assert.equal(await game(),undefined);
   await p.fill('#wt-evil','71');
   assert.equal(await value('#wt-good'),'29');
   assert.equal(await value('#wt-range'),'29');
   await p.press('#wt-range','ArrowRight');
   assert.equal(await value('#wt-evil'),'70');
   await p.fill('#wt-good','101');await p.press('#wt-good','Tab');
   assert.equal(await value('#wt-good'),'30');
   await click('#wt-reset');
   assert.equal(await selected(),best);
   assert.equal(await game(),undefined);
   // Use a known non-starter for the undo check regardless of the top ranking.
   const control=eight.find(r=>r.preset==='crossfire');
   await click('#wt-more');
   await p.check('#wt-list input[value="crossfire"]');
   await click('#wt-apply');
   assert.equal((await game()).preset,'crossfire');
   assert.equal(await p.innerText('#wt-apply'),'Verify in simulator');
   // A normal run can have different preferences and must retain them.
   await click('#b-simulate');await click('summary:text("Player strategies")');
   await p.selectOption('#gs-preset','aggressive');await p.selectOption('#gs-social','classic');
   await p.fill('#sim-count','23');await click('#sim-close');
   await click('#wt-apply');
   assert.equal(await value('#sim-count'),'10000');
   assert.equal(await value('#sim-seed'),'20001');
   assert.equal(await value('#gs-social'),'adaptive');
   assert.equal(await value('#gs-evil'),'mixed');
   assert.equal(await value('#gs-preset'),'default');
   assert.equal(await p.isChecked('#gs-compare'),false);
   await click('#sim-run');
   await p.waitForSelector('.gs-scores',{timeout:40000});
   assert.deepEqual(await p.locator('.gs-scores b').allTextContents(),[pct(control.wins.default),pct(rates.count-control.wins.default)]);
   await click('#sim-close');await click('#b-simulate');
   assert.equal(await value('#gs-social'),'classic');
   assert.equal(await value('#gs-preset'),'aggressive');
   assert.equal(await value('#sim-count'),'23');
   await click('#sim-close');
   await click('#b-undo');
   assert.equal((await game()).preset,'starter');
   await p.selectOption('#b-preset','trial');await p.selectOption('#b-verdict','single');
   assert.match(await p.innerText('#wt-current'),/no matching study/);
   const prior=await game();await click('#wt-apply');await click('#b-undo');
   assert.deepEqual(await game(),prior);
   console.log('10,000-game verification matched exactly. Strategy isolation, rules, undo and target controls passed.');
   // A ten-round variation has two independent victory rules. Confirm its
   // actual rules persist, and that scope does not compare incompatible tables.
   const variant=results.find(row=>row.preset==='v7-ww-both');
   const profile=mixed?'mixed':'cautious';
   await p.selectOption('#wt-style',profile);
   await p.selectOption('#wt-scope','variants');
   await click('#wt-more');
   const candidates=()=>p.locator('#wt-list input').evaluateAll(inputs=>inputs.map(x=>x.value).sort());
   assert.deepEqual(await candidates(),lab.results.filter(r=>r.size===8).map(r=>r.preset).sort());
   await p.check('#wt-list input[value="'+variant.preset+'"]');
   await click('#wt-apply');
   await readConfig(variant);
   assert.equal(await value('#b-preset'),variant.preset);
   await p.selectOption('#wt-scope','rules');
   const same=results.filter(row=>row.size===8&&isDeepStrictEqual(row.config?.rules,variant.config.rules)
      &&row.config?.assassin===variant.config.assassin&&row.config?.trialMode===variant.config.trialMode);
   assert.ok(same.length>1);
   if(same.length>3)await click('#wt-more');
   assert.deepEqual(await candidates(),same.map(r=>r.preset).sort());
   await p.check('#wt-list input[value="'+variant.preset+'"]');
   assert.equal(await p.innerText('#wt-apply'),'Verify in simulator');
   await click('#wt-apply');
   assert.equal(await value('#sim-count'),String(rates.count));
   assert.equal(await value('#sim-seed'),String(rates.seed));
   assert.equal(await value('#gs-preset'),profile);
   assert.equal(await value('#gs-social'),'adaptive');
   assert.equal(await value('#gs-evil'),rates.policy);
   await click('#sim-run');
   await p.waitForSelector('.gs-scores',{timeout:90000});
   const expected=[pct(variant.wins[profile]),pct(rates.count-variant.wins[profile])];
   assert.deepEqual(await p.locator('.gs-scores b').allTextContents(),expected);
   await click('#sim-close');
   await readConfig(variant);
   console.log('Variation '+variant.preset+' · '+profile+' verified '+expected.join(' / ')+' in 10,000 games. Scope matched '+same.length+' rulesets.');
   await p.selectOption('#wt-scope','base');
   await click('#wt-more');
   assert.deepEqual(await candidates(),rates.results.filter(r=>r.size===8).map(r=>r.preset).sort());
   await p.selectOption('#wt-scope','all');
   await click('#wt-more');
   let checks=0;
   for(let n=5;n<=10;n++){
     await click('[data-size="'+n+'"]');
     const pool=results.filter(r=>r.size===n);
     assert.equal(pool.length,(n===8?19:15)+lab.results.filter(r=>r.size===n).length);
     for(const style of styles){
       await p.selectOption('#wt-style',style);
       const measured=await p.evaluate(()=>{
         const field=document.querySelector('#wt-range');
         return [0,15,33,49,50,51,70,88,100].map(goal=>{
           field.value=goal;field.dispatchEvent(new Event('input',{bubbles:true}));
           return [...document.querySelectorAll('#wt-list input')].map(el=>el.value);
         });
       });
       for(const [i,target] of [0,15,33,49,50,51,70,88,100].entries()){
         const ids=measured[i];
         assert.deepEqual([...ids].sort(),pool.map(r=>r.preset).sort());
         const distances=ids.map(id=>Math.abs(pool.find(x=>x.preset===id).wins[style]-target*100));
         assert.deepEqual(distances,[...distances].sort((a,b)=>a-b));
         checks++;
       }
     }
     assert(await p.isVisible('#wt-range-note'));
     // Exercise applied settings for every recommendation, including additional roles.
     for(const row of pool){
       await p.check('#wt-list input[value="'+row.preset+'"]');
       if(await p.innerText('#wt-apply')==='Use lineup')await click('#wt-apply');
       await readConfig(row);
       assert.equal(await selected(),row.preset);
     }
   }
   console.log(checks+' ranked cases over '+styles.length+' profiles and all '+results.length+' applied lineups passed.');
   await click('[data-size="8"]');
   await p.selectOption('#wt-style','cautious');await p.fill('#wt-evil','42');
   await p.check('#wt-list input[value="rb-court-pair-8"]');
   await width(375);await width(320);await width(1180);
   assert.equal(await selected(),'rb-court-pair-8');
   await click('#wt-apply');await click('#b-redeal');
   assert.equal(await selected(),'rb-court-pair-8');
   const saved=await game();
   await p.goto(file+'#win-target');await p.reload();
   assert(await p.locator('#b-win').evaluate(el=>el.open));
   assert.equal(await value('#wt-style'),'cautious');
   assert.equal(await value('#wt-good'),'58');
   assert.deepEqual(await game(),saved);
   assert.equal(await p.locator('#b-preset option:checked').innerText(),'Avalon · Oracle and Phantom');
   assert.deepEqual(errors,[]);
   console.log('Responsive layout, stored target, restored lineup and offline access passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
