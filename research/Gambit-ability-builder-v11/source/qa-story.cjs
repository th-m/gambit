// Reopen a saved game after editing the underlying character.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {pathToFileURL}=require('node:url'),{resolve}=require('node:path');
const test=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const url=pathToFileURL(resolve(process.env.GUIDE||'dist/gambit-characters.html')).href;
   const p=await browser.newPage({viewport:{width:1160,height:875},offline:true});
   p.setDefaultTimeout(4500);
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const click=selector=>p.locator(selector).first().click(),act=a=>click('[data-gs="'+a+'"]'),select=(id,v)=>p.selectOption('#'+id,String(v));
   await p.goto(url+'#make-crosswind');
   const firstCustom=await p.locator('#catalog').evaluate(el=>JSON.parse(el.textContent).roles.length);
   test.equal(await p.inputValue('#st-name'),'Crosswind variant');
   await p.fill('#st-name','Crosswind Four');await select('ga-r0-0-count',4);await select('ga-r0-2-when','round');
   await p.locator('[data-ga-jump="ga-r0-1-when"]').click();await p.mouse.move(3,3);
   await p.locator('#studio').screenshot({path:'Crosswind-four.png'});
   await click('#st-test');
   await p.fill('#sim-count','25');await p.fill('#sim-seed','12');
   await act('go');await p.locator('.gs-scores').waitFor();
   await p.locator('tr').filter({hasText:'Crosswind Four · Watch players'}).first().locator('button').click();
   const log=await p.innerText('.gs-logbook');
   test.match(log,/Round [23] · (Yes|No) · (Somebody|Someone|Nobody) in the watched group/);
   await p.fill('#gs-search','watch players');
   test.ok(await p.locator('.gs-turn:visible').count()>=1);
   await act('save');await click('#sim-close');
   await p.waitForFunction(()=>!document.body.classList.contains('no-scroll'));
   await p.goto(url);await p.reload();
   await click('#st-mine');await click('#role-'+firstCustom);await click('[data-st-edit="'+firstCustom+'"]:visible');
   await p.fill('#st-name','Crosswind Three');await select('ga-r0-0-count',3);await click('#st-test');
   await click('summary:text("Saved replays")');await act('load-0');
   test.equal(await p.innerText('.gs-logbook'),log,'Snapshot changed');
   test.ok((await p.locator('.gs-session').textContent()).includes('Crosswind Four'));
   test.ok(!(await p.locator('.gs-session').textContent()).includes('Crosswind Three'));
   await act('home');await act('tab-batch');await p.fill('#sim-count','25');await p.fill('#sim-seed','12');await act('go');
   await p.locator('.gs-scores').waitFor();await click('summary:text("Player strategies")');await select('gs-preset','random');await act('go');
   await p.locator('.gs-compare').waitFor();await act('swap');test.match(await p.innerText('.gs-report'),/Role defaults/i);
   await click('#sim-close');await p.goto(url);await p.reload();await click('#schema-open');await click('.gs-recipe summary');await click('[data-from-role="22"]');test.equal(await p.inputValue('#st-name'),'Crosswind variant');
   test.deepEqual(errors,[]);
   console.log('Crosswind link, delayed result, rewind filter, immutable saved replay after editing, same-deal strategy comparison, and schema recipe passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,550),e.stack.slice(-220));process.exitCode=1})
