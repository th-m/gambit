// Use only ordinary guide controls to create, place, and rescore custom abilities.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try {
   const p=await browser.newPage({offline:true,viewport:{width:1330,height:920}});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4000);
   const q=x=>p.locator(x), click=s=>q(s).click(), choose=(s,v)=>p.selectOption(s,v);
   const healthy=async (mode,medic=false)=>{
     await click('#b-gr-edit');
     await click('[data-rule="health"][value="'+mode+'"]');
     if(mode==='wounds')await q('[data-rule=medic]').setChecked(medic);
     await click('button[data-apply]');
   };
   const swap=async (seat,name,disabled=false)=>{
     await click('[data-swap="'+seat+'"]');
     await choose('#b-group','My characters');
     const card=q('#b-options [data-assign]').filter({hasText:name});
     assert.equal(await card.count(),1);
     assert.equal(await card.isDisabled(),disabled,name);
     if(disabled)await p.keyboard.press('Escape');else await card.click();
   };
   const check=async()=>{
     assert(await p.isEnabled('#b-simulate'));
     await click('#b-tabs [data-tab=balance]');
     if(!await q('#b-win').evaluate(x=>x.open))await click('#b-win summary');
     assert.match(await p.innerText('#wt-current'),/no matching study/);
   };
   await p.goto(pathToFileURL(resolve(process.env.GUIDE||'dist/gambit-characters.html')).href);
   for(const [name,recipes] of [['Clinic',['medic']],['Field reader',['medic','crosswind']],['Sting',['poison']]]){
     await click('#st-new');await p.fill('#st-name',name);await click('#ga-powers');
     for(let v of recipes){
       if(v==='crosswind')v=await q('#ga-copy-power option').evaluateAll(opts=>opts.find(o=>o.textContent==='Crosswind')?.value);
       assert(v);await choose('#ga-copy-power',v);
     }
     assert.equal(await p.innerText('#st-error'),'');await click('#st-save');
   }
   await click('#b-switch');await choose('#b-preset','starter');
   await swap(4,'Clinic',true);await swap(4,'Field reader');await check();
   assert.match(await p.innerText('#b-panel'),/healing disabled/);
   await healthy('wounds');await check();assert.doesNotMatch(await p.innerText('#b-panel'),/healing disabled/);
   await swap(4,'Clinic');await healthy('classic');assert(await p.isDisabled('#b-simulate'));
   await healthy('wounds');await check();
   await swap(4,'Sting');await check();
   assert.match(await p.innerText('#b-panel'),/Sting · Poison needs antidote.*2 more completed missions/);
   await healthy('wounds',true);await check();
   assert.doesNotMatch(await p.innerText('#b-panel'),/Injuries without treatment/);
   await healthy('wounds',false);await check();
   assert.match(await p.innerText('#b-panel'),/Injuries without treatment/);
   assert.deepEqual(errors,[]);
   console.log('Pure healer, investigator + healing, wound-specific warning and missing win-rate data passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
