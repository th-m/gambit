// Use the standalone file and a fresh profile. No network, storage belonging to the user, or helper APIs in the app.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const guide=resolve(process.argv[2]||'dist/gambit-characters.html');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const page=await browser.newPage({viewport:{width:896,height:889},offline:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4000);
   await page.goto(pathToFileURL(guide).href);
   const sel=(id,value)=>page.selectOption('#'+id,String(value));
   const click=id=>page.click('#'+id);
   const json=async()=>JSON.parse(await page.locator('#st-live pre').textContent());
   const error=()=>page.locator('#st-error').textContent();
   const focused=()=>page.evaluate(()=>document.activeElement?.id);
   await click('st-new');
   const counts=await page.locator('#catalog').evaluate(el=>JSON.parse(el.textContent).roles.map(r=>r.definition.powers.length));
   assert.equal(counts.length,100);
   let total=0;
   for(let i=0;i<counts.length;i++){
     await sel('st-preset',i);
     assert.equal(await error(),'',i+' · '+await error());
     const original=(await json()).powers;
     assert.equal(original.length,counts[i],'Power count on role '+i);
     total+=original.length;
     if(original.length){
       await page.fill('#ga-label','QA check '+i);
       assert.equal((await json()).powers[0].label,'QA check '+i);
       await click('st-undo');
       assert.deepEqual((await json()).powers,original);
     }
   }
   assert.equal(total,counts.reduce((sum,n)=>sum+n,0));
   console.log('All '+counts.length+' presets open, '+total+' total powers. Every character with powers supports edit and undo.');
   await sel('st-preset',22);
   const cross=(await json()).powers[0];
   await sel('st-preset',-1);
   await page.fill('#st-name','Wind watch');
   await click('ga-powers');
   await click('st-add-power');
   await page.fill('#ga-label',cross.label);
   await sel('ga-trig-through',2);
   for(const op of ['choose','observe','report'])await sel('ga-r0-add',op);
   await sel('ga-r0-1-when','next');
   await sel('ga-r0-2-evidence','positive_result');
   const blank=(await json()).powers[0];
   const runtime=({id,targets,effects,choices,...rest})=>rest;
   assert.deepEqual(runtime(blank),runtime(cross));
   console.log('Crosswind from blank matches the preset’s executable fields.');
   const timeline=page.locator('.ga-timeline');
   await timeline.getByText('Choose',{exact:true}).click();assert.equal(await focused(),'ga-r0-0-count');
   await sel('ga-r0-0-count',4);
   await sel('ga-r0-2-when','round');
   assert.match(await timeline.innerText(),/Round 4 reveal/);
   assert.match(await page.locator('.st-prev-body p').textContent(),/4 other living players.*next reveal.*round 4/);
   const delayed=(await json()).powers[0];
   assert.equal(delayed.steps[0].count,4);assert.equal(delayed.steps[1].when,'next');assert.equal(delayed.steps[2].round,4);
   await sel('ga-r0-1-when','round');
   assert.match(await timeline.innerText(),/Observe\s+Round 4 reveal/);
   await sel('ga-r0-2-round',3);
   assert.ok(await page.locator('#st-save').isDisabled());
   await page.locator('[data-error-jump]').focus();await page.keyboard.press('Enter');
   assert.equal(await focused(),'ga-r0-2-type');
   await sel('ga-r0-2-round',4);await sel('ga-r0-1-when','next');
   await click('ga-r0-0-more');
   await page.fill('#ga-r0-0-save','watchlist');
   await page.keyboard.press('Tab');
   assert.equal((await json()).powers[0].steps[1].set,'watchlist');
   assert.equal(await error(),'');
   await click('st-save');
   await page.reload();
   await click('st-mine');
   await click('role-'+counts.length);
   await page.locator('[data-st-edit="'+counts.length+'"]:visible').first().click();
   assert.equal((await json()).powers[0].steps[0].save,'watchlist');
   console.log('Edited timing, selection size, validation jump, saved-group references and refresh passed.');
   await sel('ga-r0-add','condition');
   await sel('ga-r0-3-yes-add','decision');
   await sel('ga-r0-3-yes-0-audience','targets');
   await sel('ga-r0-3-yes-0-rule','threshold');
   await sel('ga-r0-3-yes-0-threshold',3);
   await sel('ga-r0-3-yes-0-yes-add','notify');
   assert.equal(await focused(),'ga-r0-3-yes-0-yes-0-type');
   await page.keyboard.press('Tab');
   assert.equal(await focused(),'ga-r0-3-yes-0-yes-0-value');
   await sel('ga-r0-3-yes-0-no-add','notify');
   await sel('ga-r0-3-no-add','notify');
   assert.equal(await error(),'');
   for(const width of [320,390,768,896,1280]){
     await page.setViewportSize({width,height:810});
     const overflows=await page.evaluate(()=>['#studio','.st-body','#st-form','#st-live'].filter(q=>document.querySelector(q).scrollWidth>document.querySelector(q).clientWidth+1));
     assert.deepEqual(overflows,[],width+'px');
   }
   await click('st-test');
   await page.locator('#sim-dialog[open]').waitFor();
   assert.deepEqual(errors,[]);
   console.log('Nested branches, keyboard focus, 320–1280px layout, and Save & simulate passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
