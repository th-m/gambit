// Exercise only public controls, downloads and browser-local state in an offline profile.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const data=require('./dist/gambit-characters.json');
const id=key=>String(data.characters.findIndex(c=>c.id===key));
const guide=pathToFileURL(process.env.GUIDE||process.cwd()+'/dist/gambit-characters.html').href;
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
   const page=await browser.newPage({offline:true,viewport:{width:1280,height:945}});
   const errors=[];page.setDefaultTimeout(3500);
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   const q=s=>page.locator(s),click=s=>q(s).first().click(),sel=(s,v)=>page.selectOption('#'+s,String(v)),act=name=>click('[data-gs="'+name+'"]');
   const preview=async()=>JSON.parse(await q('#st-live pre').textContent());
   await page.goto(guide);
   await click('#schema-open');
   const download=page.waitForEvent('download');
   await click('[data-save-model="all"]');
   const exported=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
   assert.deepEqual(exported,data);
   await click('#modal-body [data-tab="3"]');
   await sel('sc-section','seat');
   assert.match(await q('#sc-source').innerText(),/objective/);
   await page.keyboard.press('Escape');
   await click('#st-new');await page.fill('#st-name','Silent treasurer');
   await click('label:has(#ga-side-evil)');
   await q('#st-hidden').check();
   await q('#ga-goal-elected_captain').check();await q('#ga-goal-own_leader_alive').check();
   await click('#ga-powers');
   await click('#st-add-power');await page.fill('#ga-label','Secret mandate');
   await sel('ga-kind','reaction');await sel('ga-event','captain_elected');
   await sel('ga-gate','failures');await sel('ga-after','2');await sel('ga-r0-add','victory');
   await click('#st-add-power');await page.fill('#ga-label','Battery charge');
   await sel('ga-r1-add','choose');await sel('ga-r1-0-count',1);await sel('ga-r1-0-draw',3);
   await sel('ga-r1-add','resource');await sel('ga-r1-1-value','give');await sel('ga-r1-1-amount',2);
   await click('#st-add-power');await page.fill('#ga-label','Inherited file');
   await sel('ga-kind','reaction');await sel('ga-event','after_elimination');
   await sel('ga-r2-add','resource');await sel('ga-r2-0-value','inherit');
   await click('#st-add-power');await page.fill('#ga-label','Reserves');
   await sel('ga-uses',3);await sel('ga-r3-add','notify');
   const c=await preview();
   assert.deepEqual(c.goal.allOf,['elected_captain','own_leader_alive']);
   assert.equal(c.knowledge.hiddenFromAllies,true);assert.equal(c.knowledge.evilAllies,'if_evil_primary');
   assert.equal(c.powers[0].steps[0].value,'team');assert.equal(c.powers[0].unlock.atLeast,2);
   assert.equal(c.powers[1].steps[0].draw,3);assert.equal(c.powers[1].steps[1].amount,2);
   assert.equal(c.powers[2].steps[0].set,'victims');
   await click('#st-save');await page.reload();await click('#b-switch');
   await sel('b-preset','last-election');
   await click('[data-inspect="6"]');
   await sel('b-extra',id('thief'));await sel('b-objective',String(data.characters.length));
   await page.reload();await click('[data-inspect="6"]');
   assert.equal(await page.inputValue('#b-extra'),id('thief'));
   assert.match(await q('.b-mission').innerText(),/elected captain/i);
   assert.match(await q('[data-holder="6"]').innerText(),/Censor.*Thief.*Silent treasurer/is);
   await click('#b-simulate');await page.fill('#sim-count','50');await act('go');
   await q('.gs-scores').waitFor();
   assert.match(await q('.gs-report').textContent(),/Silent treasurer/);
   // Assigning an objective never activates the owner's other skills.
   assert.doesNotMatch(await q('.gs-report').textContent(),/Battery charge/);
   await act('tab-player');await sel('gs-seat',6);await act('go');
   assert.match(await q('.gs-player').innerText(),/Thief.*Silent treasurer/is);
   if(await q('[data-gs=finish]').isVisible())await act('finish');
   await q('.gs-verdict').waitFor();await click('#sim-close');
   await sel('b-extra','');await sel('b-objective','');
   await sel('b-preset','starter');await click('[data-inspect="1"]');
   await sel('b-extra',id('oracle'));assert.ok(await q('#b-simulate').isDisabled());
   await click('[data-clear-extra="1"]');assert.ok(await q('#b-simulate').isEnabled());
   for(const width of [320,390,896,1280]){
     await page.setViewportSize({width,height:850});
     if(await q('#b-tabs [data-tab="intel"]').isVisible())await click('#b-tabs [data-tab="intel"]');
     assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('html,#b-panel,.b-layers')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className)),[]);
   }
   // A compatible earlier save must load by stable ID even after catalog growth.
   const old=await page.evaluate(()=>{
     const prior={};
     for(const name of ['gambit.character.library','gambit.practice']){
       const raw=localStorage.getItem(name+'.v3');
       prior[name]=raw;
       localStorage.setItem(name+'.v2',raw);localStorage.removeItem(name+'.v3');
     }
     return prior;
   });
   await page.reload();
   await sel('b-preset','black-market');
   assert.deepEqual(await page.evaluate(()=>Object.fromEntries(['gambit.character.library','gambit.practice'].map(name=>[name,localStorage.getItem(name+'.v2')]))),old);
   assert.ok(await page.evaluate(()=>JSON.parse(localStorage['gambit.character.library.v3']).entries.some(e=>e.draft.name==='Silent treasurer')));
   assert.deepEqual(errors,[]);
   console.log('Expanded schema download, four-power blank build, independent goals, office + second role persistence, 50 paired simulations, play as player, invalid seat recovery and mobile layout passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
