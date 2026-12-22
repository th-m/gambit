const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await br.newPage({viewport:{width:1250,height:850},offline:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e);console.log(e.message,e.stack?.slice(0,410))});
 p.setDefaultTimeout(2500);
 const path=process.env.GUIDE||process.cwd()+'/dist/gambit-characters.html';
 await p.goto('file://'+process.cwd()+'/original/gambit-characters.html');
 const before=await p.evaluate(()=>{
    const entries=[],faults=[];
    for(let i=0;i<61;i++){
      const draft=studio.draft(i),id='custom-legacy-'+i;
      try{studio.build(draft,id);entries.push({id,draft})}catch(e){faults.push([i,e.message])}
    }
    for(const kind of studio.types){
      const draft=studio.draft(-1),id='custom-added-'+kind;
      draft.name='Added '+kind;draft.art=43;draft.extras.push(studio.add(kind));
      try{studio.build(draft,id);entries.push({id,draft})}catch(e){faults.push([kind,e.message])}
    }
    const lineup={seats:[0,7,14,9,61+22,26,28,34].map((r,i)=>({r,office:i===2?61+45:null,side:i<5?'good':'evil'})),leaders:{good:61+22,evil:'random'},trialMode:'auto',assassin:'shared',preset:'custom',seed:145691};
    return {faults,data:{'gambit.character.library.v1':JSON.stringify({version:1,entries}),'gambit.practice.v1':JSON.stringify({n:8,games:{8:lineup}}),'gambit.actors.notes.1':JSON.stringify({'custom-legacy-22':'Testing this variant',crosswind:'Keep'})}};
 });
 console.log('legacy input errors',before.faults);assert.equal(before.faults.length,0);
 await p.goto('file://'+path+'#builder');
 await p.evaluate(input=>{localStorage.clear();Object.entries(input).forEach(([k,v])=>localStorage.setItem(k,v))},before.data);
 await p.reload();
 const check=()=>p.evaluate(()=>{
   const copies=[],single=[];
   for(let i=0;i<studio.builtin;i++){
     try{const r=studio.build(studio.draft(i),'custom-new-'+i);if(JSON.stringify(r.definition.powers)!==JSON.stringify(roles[i].definition.powers))copies.push('Mismatch '+i)}catch(e){copies.push([i,e.message])}
     if(!studioValidate({version:2,characters:[roles[i].definition]}))single.push([i,studioValidate.errors?.[0]]);
   }
   return {copies,single,builtin:studio.builtin,count:roles.length,problem:studio.problem,warn:document.querySelector('#st-library-warning').textContent,lib:JSON.parse(localStorage.getItem('gambit.character.library.v3')),games:JSON.parse(localStorage.getItem('gambit.practice.v3')),notes,old:Object.fromEntries(['gambit.character.library.v1','gambit.practice.v1','gambit.actors.notes.1'].map(k=>[k,localStorage.getItem(k)]))};
 });
 const after=await check();
 console.log('migration',after.problem,after.warn,after.count,after.copies,after.single.slice(0,3));
 const legacyCount=JSON.parse(before.data['gambit.character.library.v1']).entries.length;
 assert.equal(legacyCount,78);
 assert.equal(after.builtin,100);
 assert.equal(after.lib.entries.length,legacyCount);
 assert.equal(after.problem,'');assert.equal(after.warn,'');assert.equal(after.count,after.builtin+legacyCount);assert.equal(after.copies.length+after.single.length,0);
 assert.deepEqual(after.old,before.data);assert.equal(after.notes['custom-legacy-22'],'Testing this variant');
 assert.equal(after.lib.entries[22].draft.base,'crosswind');assert.equal(after.lib.entries[22].draft.art,'crosswind');
 const seats=after.games.games[8];assert.equal(seats.seed,145691);assert.equal(seats.seats[2].office,'custom-legacy-45');assert.equal(seats.leaders.good,'custom-legacy-22');
 await p.reload();assert.deepEqual(await check(),after);
 assert.equal(await p.locator('#b-simulate').isEnabled(),true);
 console.log('test library, notes, lineups, references, all '+after.builtin+' exports OK');
 await p.goto('file://'+path);await p.reload();await p.evaluate(()=>document.querySelector('#schema-open').click());
 await p.click('#modal-body [data-tab="1"]');
 for(let i=0;i<after.builtin;i++)await p.selectOption('#sc-role-0',String(i));
 await p.click('#modal-body [data-tab="2"]');await p.click('[data-history="pass"]');
 await p.click('#modal-body [data-tab="3"]');
 await p.selectOption('#sc-section','step');
 assert.equal(await p.locator('#sc-source').innerText().then(t=>t.includes('"observe"')),true);
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{const k='gambit.character.library.v3',data=JSON.parse(localStorage[k]);data.entries[22].draft.art='unknown-portrait';localStorage[k]=JSON.stringify(data)});
 await p.reload();const missing=await check();assert.match(missing.problem,/unknown-portrait/);assert.deepEqual(missing.old,before.data);assert.deepEqual(missing.games,after.games);
 console.log('Schema sheet and unknown artwork handling OK');assert.equal(errors.length,0);
 }finally{await br.close()}
})().catch(e=>{console.error(e.message.slice(0,500),e.stack?.slice(-220));process.exitCode=1})
