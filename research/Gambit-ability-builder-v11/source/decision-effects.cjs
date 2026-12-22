'use strict';
// Test the incremental contribution of each simulator decision without
// introducing experimental switches into the actual game or its snapshots.
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),assert=require('node:assert/strict');
if(isMainThread)process.chdir(__dirname);
const study=require('./v7-study.cjs'),api=require('./engine-check.cjs');
const {primary,n,key,tables,profiles,rows}=require('../avalon/results.json');
assert.equal(study.fingerprint(),key);
const bytes=fs.readFileSync('../avalon/winners.bin');
const specs={
 ballots:['const planned=evil&&tactical(i);','const planned=false;'],
 cover:['cover=earlier>=limit&&!atStake();','cover=false;'],
 shot:['tactical(i)&&!!(missionShot||extra)','tactical(i)&&!!extra'],
 bonus:['tactical(i)&&!!(missionShot||extra)','tactical(i)&&!!missionShot'],
 risk:["if(tactical(i)&&atStake()&&(kind==='team'||kind==='target'))d.highStakes=true;",""]
};
const read=path=>fs.readFileSync(path,'utf8');
const loader=read('engine-check.cjs').split('const profile=')[0];
const build=new Function('require',loader+'\nreturn gRun');
function isolated(label){
  let source=read('engine.js');
  if(label){
    const [from,to]=specs[label];
    assert.equal(source.split(from).length,2,from);
    source=source.replace(from,to);
  }
  const fsProxy={...fs,readFileSync:(name,...args)=>name==='engine.js'?source:fs.readFileSync(name,...args)};
  return study.createRunner({...api,gRun:build(name=>name==='node:fs'?fsProxy:require(name))});
}
function actual(t,p){
  const i=rows.findIndex(r=>r.model==='v8'&&r.start===primary&&r.id===t.id&&r.profile===p);
  assert(i>=0);
  return {...rows[i],outcomes:bytes.subarray(i*n,(i+1)*n)};
}
const lineups=tables.filter(t=>['av-both','av-swaps'].includes(t.id));
function run(part){
  const effects=[];
  const modified=isolated(part);
  for(const t of lineups){
    if(t.id==='av-both'&&part==='bonus')continue;
    for(const p of profiles){
      const ref=actual(t,p);
      if(!part){
        const sample=modified.simulate(t,p,primary,100);
        assert(sample.outcomes.equals(ref.outcomes.subarray(0,100)));continue;
      }
      const cmp=modified.simulate(t,p,primary,n),d=study.paired(ref,cmp);
      if(p==='random'||part==='risk'&&!['mixed','aggressive'].includes(p))assert.equal(d.flips,0);
      effects.push({setup:t.id,style:p,decision:part,games:n,withGoodPct:ref.stats.good/100,withoutGoodPct:cmp.stats.good/100,
       effectPP:d.change,lower95PP:d.low,upper95PP:d.high,toGood:d.raised,toEvil:d.lowered});
    }
  }
  return effects;
}
async function main(){
 const names=Object.keys(specs);
 run(null);
 const groups=await Promise.all([names.slice(0,2),names.slice(2)].map(names=>new Promise((ok,fail)=>{
  const w=new Worker(__filename,{workerData:names});w.on('message',ok);w.on('error',fail);w.on('exit',code=>{if(code)fail(new Error('Worker '+code))});
 })));
 const all=groups.flat();
 assert.equal(all.length,9*profiles.length);
 const csv=[Object.keys(all[0]).join(','),...all.map(r=>Object.values(r).join(','))].join('\n');
 fs.writeFileSync('../avalon/decision-effects.csv',csv+'\n');
 console.table(all.filter(x=>['conservative','mixed','aggressive'].includes(x.style)));
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
else parentPort.postMessage(workerData.flatMap(run));
