'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict'),{rows,start,settings}=require('../balance/validate.json')
const profiles=require('../balance/profiles.json')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const errors=[]
 try{
 const page=await browser.newPage({viewport:{width:1100,height:890},offline:true})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await page.goto(pathToFileURL(resolve(process.env.GUIDE||'dist/gambit-characters.html')).href+'#builder')
 for(const [id,mode,style] of [['av-swaps','Swaps','mixed'],['av-both','Original','conservative'],['av-both','Shared','mixed'],['av-swaps','Shared','mixed']]){
   await page.click('#v9-study')
   await page.selectOption('[data-vfield="policyNew"]',mode)
   await page.selectOption('[data-vfield="styleNew"]',style)
   await page.fill('[data-vfield="seed"]',String(start))
   await page.click('[data-vcmd="study:'+id+'"]')
   await page.click('summary:has-text("Intelligence & coordination")')
   for(const [key,value] of Object.entries(profiles[mode]))assert.equal(await page.inputValue('[data-behavior="'+key+'"]'),String(value))
   assert.equal(await page.inputValue('#sim-seed'),String(start))
   assert.equal(await page.isChecked('#gs-compare'),false)
   await page.click('#sim-run')
   await page.waitForSelector('.gs-scores',{timeout:90000})
   const actual=(await page.locator('.gs-scores small').allTextContents()).map(v=>parseInt(v))
   const key=Object.keys(settings).find(k=>Object.entries(profiles[mode]).every(([field,v])=>settings[k][field]===v))
   const ref=rows.find(r=>r.tag===key&&r.profile===style&&r.id===id)
   console.log(id,mode,style,actual,'expected',ref.good)
   assert.deepEqual(actual,[ref.good,10000-ref.good])
   await page.click('#sim-close')
 }
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
