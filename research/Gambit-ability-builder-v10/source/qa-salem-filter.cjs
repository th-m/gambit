'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await br.newPage({offline:true,viewport:{width:1709,height:1303}});
  p.setDefaultTimeout(4000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  await p.goto(pathToFileURL(process.env.GUIDE||process.cwd()+'/dist/gambit-characters.html').href);
  const roles=await p.locator('#catalog').evaluate(el=>JSON.parse(el.textContent).roles);
  const subset=roles.map((r,i)=>r.groups.includes('Salem')?i:null).filter(i=>i!==null);
  assert.deepEqual(subset,[9,10,28,45,79,...Array.from({length:17},(_,i)=>83+i)]);
  const key='gambit.actors.notes.1';
  const stored=JSON.stringify({assassin:'Offline note',oracle:'Test note'});
  await p.evaluate(([key,stored])=>localStorage.setItem(key,stored),[key,stored]);
  await p.reload();
  const cards=p.locator('#grid [id^="role-"]:visible');
  for(const group of ['Avalon','Secret Hitler','BANG!','Werewolf','Gambit','Salem']){
   await p.selectOption('#game-group',group);
   assert.equal(await cards.count(),roles.filter(r=>r.groups.includes(group)).length,group);
  }
  assert.equal(await p.innerText('#matches'),'22 of 100 roles');
  for(const i of subset){
   const role=p.locator('#role-'+i),name=roles[i].references.Salem.name;
   assert.equal(await role.locator('.ref-mini strong').innerText(),name);
   await role.click();
   const box=p.locator('.ref-box[data-ref-group="Salem"]:visible').first();
   assert.equal(await box.locator('h3').innerText(),name);
   assert.equal(await box.locator('.ref-source').count(),i<85?1:2);
  }
  await p.fill('#find','Abigail Williams');
  assert.equal(await p.locator('#role-85').isVisible(),true);
  await p.click('#clear');
  assert.equal(await p.inputValue('#game-group'),'');
  assert.equal(await cards.count(),100);
  await p.click('#b-switch');
  await p.selectOption('#b-preset','salem-8');
  await p.click('[data-swap="0"]');
  await p.selectOption('#b-group','Salem');
  const picks=await p.locator('#b-options [data-assign]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.assign));
  assert.deepEqual(picks.sort((a,b)=>a-b),subset.filter(i=>roles[i].side!=='evil'));
  await p.reload();
  assert.equal(await p.inputValue('#b-preset'),'salem-8');
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),stored);
  assert.deepEqual(errors,[]);
  console.log('All 22 Salem cards, comparisons, original groups, reset, search, filtered seat choices, saved lineup and notes passed offline.');
 }finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
