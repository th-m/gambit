'use strict';
// Estimate the total effect of suppressing a single character kit at a time.
// Use the same counterfactual switch as the browser's paired comparison.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const api=require('./engine-check.cjs'),study=require('./v7-study.cjs');
const {seedAt,policy}=require('./v7-variants.cjs');
const dir=path.resolve(__dirname,process.argv.includes('--smoke')?'../test-study':'../study');
const read=name=>fs.readFileSync(path.join(dir,name));
const {key,initial,n,tables}=JSON.parse(read('tables.json'));
const {rows}=JSON.parse(read('results.json')),bytes=read('winners.bin');
const list=['av-final','av-both','av-swaps','court','sh-base','last-election','badges-7-3','ww-scan','hollow','salem'];
const runner=study.createRunner(api);
function gameWithout(t,r){
  const {cfg}=runner.prepare(t);
  const offset=rows.findIndex(x=>x.id===t.id&&x.profile==='mixed'&&x.start===initial);
  assert(offset>=0);
  const original=rows[offset];
  const alt=Buffer.alloc(n);let good=0;
  for(let j=0;j<n;j++){
    const seed=seedAt(initial,j),strategy=policy('mixed',seed,t.size);
    const g=api.gRun(cfg,seed,{seed,strategy,muted:r});
    alt[j]=+(g.winner==='good');good+=alt[j];
  }
  const contrast=study.paired({...original,outcomes:bytes.subarray(offset*n,(offset+1)*n)},
    {...original,id:api.roles[r].id,stats:{good},outcomes:alt});
  const {id,control:role,raised,lowered,flips,change,low,high}=contrast;
  return {id,role,players:t.size,profile:'mixed',games:n,goodWith:original.stats.good,goodWithout:good,
    flips,withToGood:raised,withToEvil:lowered,change,low,high};
}
async function start(){
  if(n===10000)assert.equal(key,study.fingerprint());
  const jobs=[];
  for(const name of list){
    const t=tables.find(t=>t.id===name);
    const {cfg}=runner.prepare(t);
    for(const id of new Set(cfg.seats.flatMap(s=>[s.r,s.office,s.extra]).filter(Number.isInteger))){
      const card=api.roles[id].definition;
      if(!card.powers.length&&card.knowledge?.evilAllies!=='if_evil_primary')continue;
      jobs.push([t,id]);
    }
  }
  const all=[];
  const workers=Math.min(jobs.length,5);
  await Promise.all(Array.from({length:workers},(_,i)=>new Promise((ok,fail)=>{
    const w=new Worker(__filename,{argv:process.argv.slice(2),workerData:jobs.filter((_,j)=>j%workers===i)});
    w.on('error',fail);w.on('message',results=>all.push(...results));
    w.on('exit',code=>code?fail(Error('Worker exit '+code)):ok());
  })));
  assert.equal(all.length,jobs.length);
  all.sort((a,b)=>Math.abs(b.change)-Math.abs(a.change)||a.id.localeCompare(b.id)||a.role.localeCompare(b.role));
  console.log(all.length*n,'extra matched counterfactual runs');
  const heading=Object.keys(all[0]);
  const data=[heading.join(','),...all.map(x=>heading.map(k=>x[k]).join(','))];
  fs.writeFileSync(path.join(dir,'role-impact.csv'),data.join('\n')+'\n');
  console.log(data.slice(0,7).join('\n'));
}
if(!isMainThread)parentPort.postMessage(workerData.map(([t,r])=>gameWithout(t,r)));
else start().catch(e=>{console.error(e);process.exitCode=1});
