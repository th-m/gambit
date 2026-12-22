'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const dir=path.resolve(__dirname,process.argv.includes('--smoke')?'../test-study':'../study');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const page=await browser.newPage({offline:true,viewport:{width:1280,height:1000}});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   await page.goto(pathToFileURL(path.join(dir,'index.html')).href);
   assert.equal(await page.locator('#chart .plotrow').count(),8);
   assert.match(await page.locator('#names').innerText(),/av-both.*av-swaps/);
   const study=require(path.join(dir,'results.json'));
   const pct=cell=>(cell.stats.good*100/study.n).toFixed(2)+'%';
   async function checkAvalon(start){
     assert.match(await page.locator('#names').innerText(),/av-both.*av-swaps/);
     assert.match(await page.locator('#rule').innerText(),/Villager to Vigilante.*Minion to Saboteur/);
     for(const profile of study.profileNames){
       await page.selectOption('#strategy',profile);
       const actual=await page.locator('.plotrow.heavy > span').allTextContents();
       const cell=id=>study.rows.find(r=>r.start===start&&r.profile===profile&&r.id===id);
       assert.deepEqual(actual.slice(2,4),[pct(cell('av-both')),pct(cell('av-swaps'))]);
     }
     await page.selectOption('#strategy','mixed');
   }
   await checkAvalon(study.initial);
   await page.screenshot({path:'/tmp/gambit-v8-study-wide.png'});
   let k=0;
   for(let i=0;i<8;i++){
     await page.selectOption('#family',String(i));
     const count=await page.locator('#choice option').count();
     assert(count>0,i);
     if(i===7)await checkAvalon(study.fresh);
     for(let j=0;j<count;j++){
       await page.selectOption('#choice',{index:j});
       assert.equal(await page.locator('#chart .plotrow').count(),8);
       assert((await page.locator('#metrics tr').count())>=2);
       k++;
     }
   }
   await page.selectOption('#family','0');
   await page.selectOption('#strategy','aggressive');
   assert.match(await page.locator('#subject').innerText(),/AGGRESSIVE/i);
   for(const w of [375,320,768,1280]){
     await page.setViewportSize({width:w,height:860});
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),String(w));
     assert(await page.locator('#chart').evaluate(x=>x.scrollWidth<=x.clientWidth+1),'Chart overflow '+w);
     if(w===375)await page.screenshot({path:'/tmp/gambit-v8-study-phone.png'});
   }
   assert.deepEqual(errors,[]);
   console.log(k+' comparison choices checked offline in Chromium, all seven profiles charted and widths through 320px passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
