// Exercise the offline editor in a fresh, isolated browser, including storage reload.
'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
   const page=await browser.newPage({viewport:{width:1150,height:880},offline:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4000);
   await page.goto(pathToFileURL(resolve(process.argv[2]||'dist/gambit-characters.html')).href);
   const sel=(id,value)=>page.selectOption('#'+id,String(value));
   const click=id=>page.click('#'+id);
   const json=async()=>{
     assert.equal(await page.locator('#st-error').textContent(),'');
     return JSON.parse(await page.locator('#st-live pre').textContent());
   };
   await click('st-new');
   await page.fill('#st-name','Venom medic');
   await click('ga-powers');
   await sel('ga-copy-power','poison');
   await sel('ga-chance','decreasing');
   const wd='ga-r0-1-injury';
   await sel(wd+'-delay',1);
   assert.deepEqual((await json()).powers[0].steps[1].wound,{type:'fatal',severity:2,duration:1,treatment:'antidote'});
   assert.deepEqual(await page.locator('.ga-prob b').allTextContents(),['100%','80%','60%','40%','20%']);
   await sel('ga-chance','custom');
   await page.fill('#ga-chance-1','87');await page.locator('#ga-chance-1').press('Tab');
   assert.equal((await json()).powers[0].curve.values[1],87);
   await page.fill('#ga-chance-0','101');await page.locator('#ga-chance-0').press('Tab');
   assert(await page.locator('#st-save').isDisabled());await click('st-undo');
   await sel(wd,'nonlethal');
   for(const recovery of ['natural','treatment','either']){
     await sel(wd+'-recovery',recovery);
     const w=(await json()).powers[0].steps[1].wound;
     assert.equal(w.recovery,recovery);assert.equal('duration' in w,recovery!=='treatment');assert.equal('treatment'in w,recovery!=='natural');
   }
   await sel(wd+'-delay',10);
   await sel(wd+'-treatment','antidote');
   await sel('ga-trig-through',10);
   await sel('ga-copy-power','medic');
   await sel('ga-r1-0-treatment','antidote');
   await sel('ga-chance','fixed');
   await page.fill('#ga-chance-0','95');await page.locator('#ga-chance-0').press('Tab');
   const def=await json();
   assert.equal(def.powers[1].steps[0].op,'heal');
   assert.equal(def.powers[1].curve.values[0],95);
   await click('ga-power-0');
   for(const width of [1280,896,400,320]){
     await page.setViewportSize({width,height:780});
     const overflow=await page.locator('#st-form').evaluate(n=>n.scrollWidth-n.clientWidth);
     assert(overflow<=2,'Form overflow at '+width+'px by '+overflow+'px');
   }
   await page.setViewportSize({width:1150,height:900});
   await click('st-save');await page.reload();await click('st-new');
   const i=await page.locator('#st-preset option').evaluateAll(list=>list.find(o=>o.textContent==='Venom medic')?.value);
   assert(i);await sel('st-preset',i);
   assert.deepEqual((await json()).powers,def.powers);
   assert.deepEqual(errors,[]);
   console.log('Wounds and curve controls, invalid chance, severity, recovery, 10-mission timer, treatment, 320–1280px widths and offline save/reload passed.');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
