'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1180,height:850},offline:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e);console.log(e.stack?.slice(0,300))});
 p.on('request',r=>{if(/^http/.test(r.url()))errors.push(r.url())});p.setDefaultTimeout(4800);
 const click=x=>p.locator(x).click(),check=x=>p.locator(x).check(),opt=(k,v)=>p.selectOption(k,String(v));
 const rules=()=>click('#b-gr-edit'),pane=i=>click('[data-pane="'+i+'"]'),apply=()=>click('[data-apply]');
 const game=()=>p.evaluate(()=>{const saved=JSON.parse(localStorage.getItem('gambit.practice.v3'));return saved.games[saved.n]});
 const run=async(num=100)=>{
   await click('#b-simulate');await p.fill('#sim-count',String(num));await p.uncheck('#gs-compare');await click('#sim-run');
   await p.waitForSelector('.gs-scores',{timeout:30000});const scores=(await p.locator('.gs-scores small').allTextContents()).map(x=>parseInt(x));
   assert.equal(scores.reduce((total,x)=>total+x,0),num);await click('#sim-close');return scores;
 };
 await p.goto(url.pathToFileURL(path.resolve(process.env.GUIDE||'dist/gambit-characters.html')).href+'#builder');
 await rules();await opt('[data-rule=rounds]',10);
 await check('[value=wounds]');await check('[data-rule=medic]');await pane(2);
 await opt('#gr-curve','floor');await check('[data-rule=witness]');await pane(3);await check('[data-rule=hunt]');await check('[data-rule=dayVote]');await check('[data-rule=nightGuard]');
 await pane(1);await opt('[data-time=parity]','round');await opt('[data-lock=parity]','lock');
 await click('button[aria-label="Move Evil reaches parity up"]');await apply();
 const saved=await game();assert.deepEqual(saved.rules.assassinCurve,[100,80,60,40,20,20,20,20,20,20]);
 assert.equal(saved.rules.victory.parity.lock,true);assert.equal(saved.rules.priority[1],'parity');
 await p.reload();assert.deepEqual(await game(),saved);console.log('Wounds, curve, full setup reload',await run(500));
 await click('[data-size="6"]');await rules();await opt('#gr-split',3);await pane(1);await opt('[data-time=parity]','immediate');await apply();
 assert(await p.isDisabled('#b-simulate'));assert((await p.innerText('#b-panel')).includes('Evil wins at the deal'));
 await rules();await pane(1);await opt('[data-time=parity]','round');await apply();
 assert.equal((await game()).seats.filter(x=>x.side==='evil').length,3);
 console.log('3–3 parity blocker and round recheck',await run());
 await click('[data-size="7"]');await opt('#b-preset','personal');await rules();await pane(1);
 const goal=p.locator('[data-goal]').first();await goal.selectOption('exclusive');
 for(let i=0;i<4;i++)await click('button[aria-label="Move Exclusive objective up"]');
 await apply();assert.equal((await game()).rules.priority[0],'objective');
 console.log('Goal and priority',await run(1000));
 await p.setViewportSize({width:350,height:740});
 await rules();for(const i of [0,1,2,3]){
   await pane(i);
   const gap=await p.locator('.gr-page').evaluate(v=>v.scrollWidth-v.clientWidth);
   assert(gap<=1,'Overflow in pane '+i+': '+gap);
 }
 await click('#gr-rules header [data-cancel]');
 if(await p.locator('#wt-scope').count()){
   await click('#b-win summary');await opt('#wt-scope','variants');assert(await p.locator('#wt-list input').count());
   await click('#wt-apply');await click('#wt-apply');assert.equal(await p.inputValue('#sim-count'),'10000');
   await click('#sim-close');await opt('#wt-scope','rules');assert.match(await p.innerText('#wt-current'),/Current lineup/);
 }
 await p.setViewportSize({width:1280,height:900});
 await click('[data-size="8"]');await opt('#wt-scope','all');await opt('#wt-style','mixed');
 await click('#wt-reset');await click('#wt-more');
 const study=require('../study/results.json');
 const rate=row=>(100*row.stats.good/row.n).toFixed(2)+'%';
 await click('#wt-styles-toggle');
 for(const id of ['av-both','av-swaps']){
   await p.check('#wt-list input[value="v7-'+id+'"]');
   const cells=study.rows.filter(row=>row.id===id&&row.start===study.initial);
   const sorted=cells.slice().sort((a,b)=>a.stats.good-b.stats.good);
   assert.equal(cells.length,7);
   assert.equal(await p.innerText('#wt-spread'),rate(sorted[0])+' – '+rate(sorted.at(-1)));
   const repeat=study.rows.find(row=>row.id===id&&row.start===study.fresh&&row.profile==='mixed');
   assert((await p.innerText('#wt-fresh')).includes(rate(repeat)+' Good'));
   assert.deepEqual(await p.locator('.wt-profile b').allTextContents(),cells.map(rate));
   assert.equal(await p.innerText('.wt-active b'),rate(cells.find(r=>r.profile==='mixed')));
 }
 await p.setViewportSize({width:320,height:744});
 assert(await p.locator('#b-win').evaluate(v=>v.scrollWidth<=v.clientWidth+1));
 await p.check('#wt-list input[value="salem-8"]');
 const salem=study.rows.find(row=>row.id==='salem'&&row.start===study.fresh&&row.profile==='mixed');
 assert.equal(await p.isVisible('#wt-fresh'),!!salem);
 if(salem)assert((await p.innerText('#wt-fresh')).includes(rate(salem)+' Good'));
 assert.deepEqual(errors,[]);console.log('Compact viewport, 7 play styles, holdout data and offline access passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
