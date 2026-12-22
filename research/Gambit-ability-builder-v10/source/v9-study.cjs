'use strict';
// The two Avalon definitions come from v8. All runs use the v9 decision
// code directly with no simulation patches or rule overrides.
const fs=require('node:fs'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {createHash}=require('node:crypto');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
if(isMainThread)process.chdir(__dirname);
const dir='../balance/';
if(isMainThread)fs.mkdirSync(dir,{recursive:true});
const read=f=>fs.readFileSync(f,'utf8');
const save=(file,data)=>fs.writeFileSync(dir+file,typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data,null,2)+'\n');
const get=f=>JSON.parse(read(dir+f));
const {profileNames,seedAt,policy}=require('./v7-variants.cjs');
const {paired}=require('./v7-study.cjs');
const {gNormalizeBehavior:normalize,gBehaviorDefaults:base}=new Function(read('strategies.js')+'\nreturn {gNormalizeBehavior,gBehaviorDefaults}')();
const ids=['av-both','av-swaps'],profiles=profileNames,scored=profiles.filter(p=>p!=='random');
const seeds={archive:810209923,pilot:355271047,qualify:192432839,validate:1691172581};
const settingsID=x=>[x.coordination,x.deduction,x.bluffing,x.sharing,x.mistakes].join('-');
const scenarios=specs=>Object.fromEntries(specs.map(b=>{const q=normalize({...base,...b});return [settingsID(q),q]}));
const defaults=settingsID(base),independent=settingsID({...base,coordination:0});
const frozen=()=>createHash('sha256').update(['engine.js','strategies.js','catalog.js','specific.js','experiments.js','original/gambit-characters.html','v7-variants.cjs','v7-study.cjs',dir+'reference.json'].map(read).join('\0')).digest('hex');
const capture=()=>{
 const root=fs.existsSync('../../Gambit-ability-builder-v8/avalon/winners.bin')?'../../Gambit-ability-builder-v8/':'../';
 const old=require(root+'avalon/results.json'),bytes=fs.readFileSync(root+'avalon/winners.bin');
 const effects=read(root+'avalon/decision-effects.csv').trim().split('\n').map(s=>s.split(',')).filter(r=>r[2]==='cover');
 const rows=old.rows.filter(r=>r.model==='v8'&&r.start===seeds.archive&&ids.includes(r.id));
 const ref=old.tables.filter(t=>ids.includes(t.id));
 assert.equal(rows.length,14);assert.equal(effects.length,14);assert.equal(old.n,10000);
 const catalog=require(root+'gambit-characters.json').characters;
 const active=new Set(ref.flatMap(t=>t.config.seats.flatMap(s=>[s.r,s.office])).filter(Boolean));
 const records=catalog.map(r=>active.has(r.id)?r:{id:r.id,name:r.name,alignment:r.alignment});
 const original=structuredClone(ref[0].config);
 original.seats[2].r='vigilante';original.seats[7].r='saboteur';
 assert.deepEqual(original,ref[1].config);
 const controls=Buffer.concat(rows.map(r=>{const i=old.rows.indexOf(r);return bytes.subarray(i*old.n,(i+1)*old.n)}));
 save('reference.json',{key:old.key,tables:ref,records,cells:rows.map(r=>{
   const e=effects.find(e=>e[0]===r.id&&e[1]===r.profile);
   assert.equal(r.stats.good,Math.round(e[4]*100));
   return {id:r.id,profile:r.profile,good:r.stats.good,solo:Math.round(e[5]*100),toGood:+e[9],toEvil:+e[10]};
 }),sha256:createHash('sha256').update(controls).digest('hex')});
 save('v8.bin',controls);
};
if(isMainThread&&(!fs.existsSync(dir+'reference.json')||process.argv.includes('--capture')))capture();
const ref=get('reference.json'),source=frozen();
const book=ref.records.map(definition=>({definition,id:definition.id,name:definition.name,side:definition.alignment}));
const index=id=>{if(id===null||id==='random')return id;const k=book.findIndex(r=>r.id===id);assert(k>=0);return k};
const tables=ref.tables.map(t=>({...t.config,policy:'mixed',social:true,tactics:true,preset:'custom',
  seats:t.config.seats.map(s=>({...s,r:index(s.r),office:index(s.office)})),leaders:{good:index(t.config.leaders.good),evil:index(t.config.leaders.evil)}}));
const guide=read('original/gambit-characters.html');
const part=(a,b)=>guide.slice(guide.indexOf(a),guide.indexOf(b,guide.indexOf(a)+a.length));
const script=[part('function trialVerdict(','const gatedCharacters'),part('function practiceSeed(','function practiceReplay('),...['strategies.js','catalog.js','experiments.js','engine.js','specific.js'].map(read)];
const {gRun,gTrace,gSnapshot,gCompact}=new Function('roles',script.join('\n')+'\nreturn {gRun,gTrace,gSnapshot,gCompact}')(book);
function cell({tag,behavior,id,profile,n,start,record}){
 const cfg={...tables[ids.indexOf(id)],behavior,seed:start};
 const row={tag,id,profile,n,start,good:0,points:0,missions:0,leaderGood:0,leaderEvil:0,overrideGood:0,overrideEvil:0,byLeader:0,vigilante:0,bonus:0,
   eligible:0,fails:0,failed:0,crewsWithEvil:0,evilCaptain:0,rejections:0,shots:0,hits:0,trials:0,executions:0,claims:0,bluffs:0,cover:0,urgent:0,blocks:0,mistakes:0};
 const outcomes=Buffer.alloc(n),deals=Buffer.alloc(27*n);
 // 8 shuffled name indices, 8 initial captain positions, 2 leaders, 1
 // Witness, then all 8 style indices. Roles and office ids are in reference.
 let k=0;
 const names=['Jo','Rae','Kit','Mina','Theo','Ada','Leo','Bea'];
 function onStart(d){
   for(const name of d.names)deals[k++]=names.indexOf(name);
   for(const i of d.order)deals[k++]=i;
   for(const i of d.leaders)deals[k++]=i;
   deals[k++]=d.witness;
   for(const p of d.styles)deals[k++]=profiles.indexOf(p);
 }
 const v=index('vigilante'),s=index('saboteur');
 for(let j=0;j<n;j++){
   const seed=seedAt(start,j),strategy=policy(profile,seed,8);
   const game=gRun(cfg,seed,{seed,strategy,onStart});
   if(game.winner!=='good'&&game.winner!=='evil')throw Error('Unexpected outcome');
   const good=game.winner==='good',m=game.measures;
   outcomes[j]=+good;row.good+=+good;row.points+=+(game.byPoints==='good');row.missions+=game.missions;
   for(const p of game.players)if(p.leader&&!p.alive)row[p.side==='good'?'leaderGood':'leaderEvil']++;
   if(game.overrides)row[good?'overrideGood':'overrideEvil']++;
   row.byLeader+=+(game.cause==='byLeader');
   if(id===ids[1]){row.vigilante+=game.uses[v];row.bonus+=game.uses[s]-1}
   row.eligible+=m.tacticalBallots;row.fails+=m.tacticalFails;
   row.failed+=m.failed;row.crewsWithEvil+=m.evilPresent;row.evilCaptain+=m.evilLed;
   row.rejections+=m.rejections;row.trials+=m.trials;row.executions+=m.executions;
   row.shots+=m.assassinAttempts||0;row.hits+=m.assassinHits||0;
   row.claims+=m.socialClaims;row.bluffs+=m.socialBluffs;
   row.cover+=m.tacticalCover;row.urgent+=m.tacticalUrgent;row.blocks+=m.tacticalBlocks;
   row.mistakes+=m.behaviorMistakes||0;
 }
 assert.equal(k,deals.length);assert(!deals.includes(255));assert.equal(row.good,row.points+row.overrideGood-row.overrideEvil);
 assert(row.fails<=row.eligible&&row.eligible>=row.crewsWithEvil&&row.missions>=row.crewsWithEvil);
 return {...row,outcomes,deals:record?deals:null,dealHash:createHash('sha256').update(deals).digest('hex')};
}
const workers=+process.env.WORKERS||10;
async function batch(label,settings,n,start){
 const jobs=Object.entries(settings).flatMap(([tag,behavior],i)=>ids.flatMap((id,h)=>profiles.map(profile=>({tag,behavior,id,profile,n,start,record:i===0&&h===0}))));
 const before=Date.now(),rows=[],stamp=()=>Math.round((Date.now()-before)/1000)+'s';
 console.log(label,jobs.length*n,'games',workers,'workers');
 await Promise.all(Array.from({length:Math.min(jobs.length,workers)},()=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename,{workerData:source});
   const next=()=>{const job=jobs.shift();if(job)w.postMessage(job);else{w.terminate();resolve()}};
   w.on('message',x=>{
     rows.push({...x,outcomes:Buffer.from(x.outcomes)});
     if(rows.length%100===0)console.log(label,rows.length*n,stamp());
     next();
   }); w.on('error',reject);next();
 })));
 const tags=Object.keys(settings);
 rows.sort((a,b)=>tags.indexOf(a.tag)-tags.indexOf(b.tag)||ids.indexOf(a.id)-ids.indexOf(b.id)||profiles.indexOf(a.profile)-profiles.indexOf(b.profile));
 assert.equal(source,frozen());
 const deals=profiles.map(p=>rows.find(r=>r.profile===p));
 for(const r of rows){
   assert.equal(r.dealHash,deals[profiles.indexOf(r.profile)].dealHash,'Mismatched assignment');
   if(r.profile==='random')assert(r.outcomes.equals(rows.find(x=>x.id===r.id&&x.profile==='random').outcomes),'Random changed');
 }
 const data={source,n,start,settings,rows:rows.map(({outcomes,deals,...r})=>r)};
 save(label+'-deals.bin.gz',zlib.gzipSync(Buffer.concat(deals.map(r=>r.deals))));
 save(label+'-winners.bin.gz',zlib.gzipSync(Buffer.concat(rows.map(r=>r.outcomes))));
 save(label+'.json',data);
 console.log(label,'complete',rows.length*n,stamp());
 return {...data,rows};
}
const lookup=(rows,tag,id,profile)=>rows.find(x=>x.id===id&&x.profile===profile&&x.tag===tag);
function compare(after,before){
 return paired({...after,stats:after},{...before,stats:before});
}
function checkArchive(data){
 const bytes=fs.readFileSync(dir+'v8.bin');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),ref.sha256);
 const cells=ref.cells.map(({id,profile,good,solo,toGood,toEvil},i)=>{
   const a=lookup(data.rows,defaults,id,profile),b=lookup(data.rows,independent,id,profile);
   assert(a.outcomes.equals(bytes.subarray(i*10000,(i+1)*10000)),id+profile+' v8 drift');
   const r=compare(a,b);
   assert.deepEqual([a.good,b.good,r.raised,r.lowered],[good,solo,toGood,toEvil]);
   return [id,profile,good,solo,toGood,toEvil].join(',');
 });
 console.log('All 140,000 v8 outcomes and all 14 independent counts and paired winner changes match.');
 save('baseline.csv',['lineup,strategy,v8Good,independentGood,coordinationToGood,coordinationToEvil',...cells].join('\n')+'\n');
}
function load(label){
 const data=get(label+'.json');assert.equal(data.source,source,label+' model changed');
 const bytes=zlib.gunzipSync(fs.readFileSync(dir+label+'-winners.bin.gz'));
 const deals=zlib.gunzipSync(fs.readFileSync(dir+label+'-deals.bin.gz'));
 assert.equal(bytes.length,data.rows.length*data.n);assert.equal(deals.length,27*data.n*profiles.length);
 for(const [i,r] of data.rows.entries()){
   r.outcomes=bytes.subarray(i*r.n,(i+1)*r.n);assert.equal(r.outcomes.reduce((s,a)=>s+a,0),r.good);
   const pos=profiles.indexOf(r.profile)*27*r.n;
   assert.equal(r.dealHash,createHash('sha256').update(deals.subarray(pos,pos+27*r.n)).digest('hex'));
 }
 return data;
}
if(!isMainThread&&require.main===module){
 assert.equal(source,workerData);
 parentPort.on('message',job=>parentPort.postMessage(cell(job)));
}
module.exports={ids,profiles,scored,seeds,ref,base,settingsID,normalize,scenarios,defaults,independent,source,tables,gRun,gTrace,gSnapshot,gCompact,book,lookup,compare,batch,load,save,get,dir,cell,checkArchive,seedAt,policy};
if(isMainThread&&require.main===module){
 (async()=>{
   checkArchive(await batch('baseline',scenarios([{}, {coordination:0}]),10000,seeds.archive));
 })().catch(e=>{console.error(e);process.exitCode=1});
}

