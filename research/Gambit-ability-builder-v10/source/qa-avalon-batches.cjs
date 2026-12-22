'use strict';
// Use a fresh offline browser with the actual delivered file and its widgets.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {resolve}=require('node:path'), {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {rows,primary,n}=require('../avalon/results.json');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const errors=[];
   for(const id of ['av-both','av-swaps']){
     const page=await browser.newPage({offline:true,viewport:{width:1180,height:850}});
     page.on('pageerror',e=>errors.push(e.message));
     page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
     await page.goto(pathToFileURL(resolve(process.env.GUIDE||'dist/gambit-characters.html')).href+'#builder');
     await page.selectOption('#b-preset','v7-'+id);
     await page.click('#b-simulate');
     assert.equal(await page.inputValue('#gs-social'),'adaptive');
     await page.fill('#sim-count',String(n));await page.fill('#sim-seed',String(primary));
     await page.uncheck('#gs-compare');
     await page.click('summary:text("Player strategies")');
     await page.selectOption('#gs-preset','mixed');
     for(const model of ['v8','v7']){
       if(model==='v7')await page.selectOption('#gs-social','v7');
       await page.click('#sim-run');
       await page.waitForSelector('.gs-scores',{timeout:80000});
       const actual=(await page.locator('.gs-scores small').allTextContents()).map(v=>parseInt(v));
       const {stats}=rows.find(r=>r.start===primary&&r.id===id&&r.profile==='mixed'&&r.model===model);
       assert.deepEqual(actual,[stats.good,stats.evil]);
       console.log(id,model,'mixed',actual.join(' / '),'in',n,'games');
     }
     await page.close();
   }
   assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
