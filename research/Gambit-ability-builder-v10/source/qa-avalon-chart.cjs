'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {resolve}=require('node:path'), {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'), fs=require('node:fs');
const rows=require('../avalon/results.json');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const page=await browser.newPage({offline:true,viewport:{width:1150,height:900}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   await page.goto(pathToFileURL(resolve('../avalon/index.html')).href);
   assert.deepEqual(errors,[]);
   for(const href of await page.locator('a[href]').evaluateAll(els=>els.map(e=>e.href)))assert(fs.existsSync(new URL(href)),href);
   assert.match(await page.locator('#names').innerText(),/Witness and Judge \(v8\).*Vigilante and Saboteur \(v8\)/);
   await page.screenshot({path:'/tmp/gambit-avalon-v8.png'});
   const ids=[['v8','av-both','v8','av-swaps'],['v7','av-both','v7','av-swaps'],...['av-both','av-swaps','av-final'].map(id=>['v7',id,'v8',id])];
   for(const [set,start] of [rows.primary,rows.picker].entries()){
     await page.selectOption('#family',String(set));
     assert.equal(await page.locator('#choice option').count(),ids.length);
     for(const [index,[ma,ia,mb,ib]] of ids.entries()){
       await page.selectOption('#choice',{index});
       for(const profile of rows.profiles){
         await page.selectOption('#strategy',profile);
         const find=(model,id)=>rows.rows.find(r=>r.model===model&&r.id===id&&r.profile===profile&&r.start===start);
         const a=find(ma,ia),b=find(mb,ib);
         const values=await page.locator('#chart .heavy > span').allTextContents();
         const rates=[a,b].map(r=>(r.stats.good/100).toFixed(2)+'%');
         assert.deepEqual(values.slice(2,4),rates);
         const details=(await page.locator('#detail dd').allTextContents()).map(v=>Number(v.replaceAll(',','')));
         assert.equal(details.reduce((x,y)=>x+y,0),10000);
         assert.equal(details[0]-details[2],b.stats.good-a.stats.good);
         assert.match(await page.innerText('#foot'),new RegExp('Seed '+start));
       }
     }
   }
   for(const width of [320,375,900,1150]){
     await page.setViewportSize({width,height:800});
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     assert(await page.locator('#chart').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   }
   assert.deepEqual(errors,[]);
   console.log('Offline Avalon chart verified for 70 paired comparisons, sample size, winner changes, links and four viewport widths.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
