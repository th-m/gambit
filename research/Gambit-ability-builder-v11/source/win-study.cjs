'use strict';
// Reproduce the table with the same gBatch and seed schedule as the browser.
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const read=p=>fs.readFileSync(p,'utf8');
const supplementary=require('./rulebook-lineups.json');
const study={seed:20001,count:10000,social:true,policy:'mixed'};
function studyKey(html,characters){
 const start=html.indexOf('const rosters='),end=html.indexOf('function validSetup(',start);
 assert(start>=0&&end>start);
 const parts=['engine.js','experiments.js','specific.js','strategies.js','catalog.js','original/gambit-characters.html','engine-check.cjs'].map(read);
 return createHash('sha256').update(JSON.stringify([study,parts,html.slice(start,end),characters,supplementary])).digest('hex');
}
module.exports={studyKey};
async function run(){
 const {makeGame,presetsFor,gBatch,gSnapshot,roles}=require('./engine-check.cjs');
 if(!isMainThread){
  const role=id=>{
   if(id===null||id==='random')return id;
   const i=roles.findIndex(row=>row.id===id);
   assert(i>=0,'Missing character '+id);
   return i;
  };
  for(const {size,preset,config} of workerData.tables){
   const base=config?{
    ...config,preset:'custom',seed:study.seed,
    seats:config.seats.map(s=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,k==='side'?v:role(v)]))),
    leaders:{good:role(config.leaders.good),evil:role(config.leaders.evil)}
   }:makeGame(size,preset,study.seed);
   const cfg={...base,policy:study.policy,social:study.social};
   assert.equal(cfg.seats.length,size);
   assert.equal(cfg.preset,config?'custom':preset);
   const wins={};
   for(const strategy of workerData.profiles){
    const setup=gSnapshot(cfg,study.seed,{preset:strategy,players:{},rules:[]});
    const r=await gBatch(setup,study.count,()=>{},new AbortController().signal,false);
    assert.equal(r.good+r.evil,study.count);
    wins[strategy]=r.good;
   }
   parentPort.postMessage({size,preset,wins});
  }
  return;
 }
 const profiles=Object.keys(new Function(read('strategies.js')+';return gPresets;')());
 const fingerprint=()=>studyKey(read('dist/gambit-characters.html'),JSON.parse(read('dist/gambit-characters.json')).characters);
 const key=fingerprint();
 const tables=[5,6,7,8,9,10].flatMap(size=>presetsFor(size).map(preset=>({size,preset}))).concat(supplementary);
 const rows=new Map(),workers=Number(process.env.WORKERS)||8;
 await Promise.all(Array.from({length:workers},(_,i)=>new Promise((ok,fail)=>{
   const w=new Worker(__filename,{workerData:{profiles,tables:tables.filter((_,k)=>k%workers===i)}});
   w.on('message',row=>{
     rows.set(row.size+'/'+row.preset,row);
     console.log(rows.size+'/'+tables.length,row.size,row.preset,row.wins.default);
   });
   w.on('error',fail);
   w.on('exit',code=>code?fail(Error('Worker exit '+code)):ok());
 })));
 assert.equal(fingerprint(),key,'Simulation inputs changed during study');
 assert.equal(rows.size,tables.length);
 const results=tables.map(t=>rows.get(t.size+'/'+t.preset));
 fs.writeFileSync('win-rates.json',JSON.stringify({...study,key,results},null,2)+'\n');
 console.log('Completed',results.length*profiles.length*study.count,'games');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
