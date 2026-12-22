'use strict'
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const guide=pathToFileURL(resolve(process.env.GUIDE||'dist/gambit-characters.html')).href
;(async()=>{
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
 const page=await browser.newPage({offline:true,viewport:{width:1260,height:920}})
 page.setDefaultTimeout(4500)
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 const q=s=>page.locator(s),btn=a=>q('[data-vcmd="'+a+'"]').first(),click=a=>btn(a).click()
 const field=s=>q('[data-vfield="'+s+'"]')
 const choose=(k,v)=>field(k).selectOption(v)
 const number=async(k,v)=>{await field(k).fill(String(v));await field(k).blur()}
 const capture=async id=>page.screenshot({path:'/tmp/v9-'+id+'.png'})
 const validateLayout=async()=>assert(await page.evaluate(()=>['v9','v9-content','v9-foot'].every(id=>{const e=document.getElementById(id);return e.scrollWidth<=e.clientWidth+1})))
 await page.goto(guide+'#formats')
 await q('#v9[open]').waitFor()
 for(const [m,label] of Object.entries({mission:'Avalon',election:'Secret Hitler',hunt:'Werewolf',hearing:'Salem',marshal:'BANG!'})){
   await click('tab:setup');await choose('format',m)
   for(const variant of [false,true]){
     if(variant){
       await click('tab:setup');await number('limit',m==='marshal'?3:4)
       await choose('fallback','survivors')
     }
     assert.equal(await btn('tab:simulate').last().isDisabled(),false)
     await click('tab:simulate')
     await number('runs',4);await number('seed',23)
     await click('batch');await btn('first').waitFor()
     const result=await q('.v9-result').getAttribute('class');assert(result)
     const downloaded=page.waitForEvent('download');await click('result')
     const data=JSON.parse(fs.readFileSync(await (await downloaded).path(),'utf8'))
     assert.equal(data.result.total,4);assert.equal(data.result.good+data.result.evil+data.result.draw,4)
     await click('first')
     const end=async()=>q('#v9 .v9-box h3').innerText()
     const verdict=await end()
     assert.match(verdict,/wins|Draw/)
     await click('rewind');await click('finish');assert.equal(await end(),verdict)
     await click('exit')
     await click('direct')
     await click('suggest');await click('keep');await click('finish');assert.equal(await end(),verdict)
     await click('exit')
     await click('play')
     assert.equal(await btn('rewind').count(),0)
     if(await btn('finish').count())await click('finish')
     assert.equal(await end(),verdict)
     await click('exit')
     if(variant){
       await click('tab:files');await click('resume:0')
       if(await btn('finish').count())await click('finish')
       assert.equal(await end(),verdict);await click('exit')
     }
     console.log(label,variant?'custom':'preset',verdict,JSON.stringify(data.result.reasons))
   }
 }
 await click('tab:setup');await choose('format','mission');await choose('versionChoice','original')
 await click('tab:roles');await click('focus:2');await choose('role','medic')
 assert.equal(await q('#v9-foot [data-vcmd="tab:simulate"]').isDisabled(),true)
 await click('skill');await choose('abilities.0.effect','investigate')
 assert.equal(await q('#v9-foot [data-vcmd="tab:simulate"]').isDisabled(),false)
 await click('tab:setup');await field('wounds').check()
 await click('tab:phases');await click('repeat:phases:1');await click('up:phases:1');await click('down:phases:0')
 assert.equal(await q('[data-vfield^="phases."][data-vfield$=".type"]').count(),4)
 await click('tab:files');await field('newName').fill('My test roster');await click('save')
 await click('tab:setup');await field('wounds').uncheck()
 await page.reload();await q('#v9[open]').waitFor()
 assert(!await field('wounds').isChecked())
 await click('tab:files')
 page.on('dialog',d=>d.accept())
 await click('open:0');assert(await field('wounds').isChecked())
 await click('tab:roles');await click('focus:2');assert.equal(await field('role').inputValue(),'medic')
 await click('tab:setup');await choose('format','marshal');await choose('versionChoice','original')
 await click('tab:cards');await click('card');await field('cards.deck.0.name').fill('Tiebreaker');await field('cards.deck.0.name').blur()
 await choose('cards.deck.0.effect','draw');await choose('cards.deck.0.target','self')
 await click('tab:files')
 const download=page.waitForEvent('download');await click('export');const path=await (await download).path()
 assert.equal(JSON.parse(fs.readFileSync(path,'utf8')).config.cards.deck[0].name,'Tiebreaker')
 const chooser=page.waitForEvent('filechooser');await click('import');await (await chooser).setFiles(path)
 await field('format').waitFor()
 for(const w of [1280,390,320]){
   await page.setViewportSize({width:w,height:810})
   for(const tab of ['setup','roles','phases','cards','wins','simulate','files']){
     await click('tab:'+tab);await validateLayout();if(w===390||w===1280)await capture(w+'-'+tab)
   }
 }
 await click('tab:simulate');await click('direct');await capture('play')
 assert.deepEqual(errors,[])
 console.log('5 presets and 5 variants passed player, director and batch. Rewind, restore, roster compatibility, card export/import, and mobile layout passed.')
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
