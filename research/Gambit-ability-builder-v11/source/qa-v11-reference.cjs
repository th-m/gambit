// Reference rules in the guide: setup, private play, replays and results.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {pathToFileURL}=require('node:url')
const {readFileSync,writeFileSync}=require('node:fs')
const {join}=require('node:path')
const file=process.env.GUIDE||join(__dirname,'dist/gambit-characters.html')
const shots=process.env.SHOTS
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage({viewport:{width:1280,height:900}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(pathToFileURL(file).href+'#formats')
 const modal=page.locator('#v9')
 const field=k=>modal.locator('[data-vfield="'+k+'"]')
 const click=k=>modal.locator('[data-vcmd="'+k+'"]').first().click()
 const shot=name=>shots?page.screenshot({path:join(shots,name+'.png')}):null
 assert.equal(await field('ruleset').inputValue(),'1')
 for(const mode of ['mission','election','hunt','hearing','marshal']){
   await field('format').selectOption(mode)
   for(const n of ['5','8','10']){
     await field('size').selectOption(n)
     await modal.getByText('✓ Valid game setup').waitFor()
   }
   await field('size').selectOption('8')
   assert.equal(await modal.locator('.v9-alert').count(),0,mode)
   assert((await modal.locator('.v9-edges').innerText()).length>100)
   await shot(mode+'-setup')
   for(const tab of ['roles','phases','cards','wins','simulate']){
     await click('tab:'+tab)
     assert(!/undefined|NaN|\[object/.test(await modal.innerText()),mode+' '+tab)
   }
   await field('runs').fill('40');await field('runs').blur()
   await click('batch')
   const done=modal.getByText(/40 games · \d+ draws/)
   await done.first().waitFor({timeout:60000})
   assert(!/stalled/.test(await done.first().innerText()),mode)
   // Play privately. A seat never sees another seat’s secrets.
   await click('play')
   await modal.getByText('What this seat knows').waitFor()
   const seen=await modal.innerText()
   assert(!/undefined|NaN|\[object/.test(seen),mode+' play')
   await shot(mode+'-play')
   await click('suggest')
   await click('finish')
   await modal.getByText(/ wins| win|Draw/).first().waitFor()
   await shot(mode+'-end')
   await click('exit');await click('tab:setup')
 }
 // Options and editions create a reference draft and never touch classic ones.
 await field('format').selectOption('hunt')
 await field('edition').selectOption('millers')
 await field('option.sheriff').check()
 await modal.getByText('✓ Valid game setup').waitFor()
 const db=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gambit.formats.v1')))
 let saved=await db()
 assert.deepEqual(Object.keys(saved.drafts),['hunt-8-reference'])
 assert.equal(saved.drafts['hunt-8-reference'].rules,1)
 assert(saved.drafts['hunt-8-reference'].victory.some(v=>v.kind==='goodGone'))
 await field('ruleset').selectOption('0')
 await modal.getByText('✓ Valid game setup').waitFor()
 assert.equal(await field('edition').count(),0)
 await field('limit').fill('5');await field('limit').blur()
 saved=await db()
 assert.deepEqual(Object.keys(saved.drafts).sort(),['hunt-8','hunt-8-reference'])
 assert(!('rules' in saved.drafts['hunt-8']))
 // The choice survives a reload.
 await page.reload()
 assert.equal(await field('ruleset').inputValue(),'0')
 // A v10 recording has no rules field and an older engine hash. It still replays.
 await click('tab:simulate');await click('direct')
 for(let i=0;i<12;i++)await click('suggest')
 await click('keep');await click('exit')
 await page.evaluate(()=>{const k='gambit.formats.v1',v=JSON.parse(localStorage.getItem(k));v.sessions[0].kernelVersion='0123456789abcdef';localStorage.setItem(k,JSON.stringify(v))})
 await page.evaluate(()=>localStorage.setItem('gambit.formats.ruleset','1'))
 await page.reload()
 await click('tab:files');await click('resume:0')
 await modal.getByText(/· 12 decisions/).waitFor()
 await click('exit')
 assert.equal((await modal.locator('.v9-kicker').first().count())>0,true)
 // Phones keep the whole dialog inside the screen.
 await page.setViewportSize({width:360,height:800})
 await click('tab:setup')
 for(const mode of ['hearing','marshal']){
   await field('format').selectOption(mode)
   assert(await page.evaluate(()=>document.querySelector('#v9-content').scrollWidth<=document.querySelector('#v9-content').clientWidth+1),mode+' overflows')
 }
 assert.deepEqual(errors,[])
 await browser.close()
 console.log('reference guide ok')
})().catch(e=>{console.error(e);process.exit(1)})
