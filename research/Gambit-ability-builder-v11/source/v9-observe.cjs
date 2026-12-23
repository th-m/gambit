'use strict';
// A second read of the held-out games. Every recorded winner must match
// the decision-free observer run. Replays add no observations to the sample.
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const assert=require('node:assert/strict');
const {ids,book,tables,gRun,seedAt,policy,load,save}=require('./v9-study.cjs');
function measure({row,behavior}){
 const {tag,id,profile,n,start,outcomes}=row;
 const cfg={...tables[ids.indexOf(id)],behavior},r={tag,id,profile,n,start,knownPairs:0,bothFail:0,neitherFail:0,oneFail:0,dualEarly:0,pairsEarly:0,
   shot1:0,shot2:0,shot3:0,shot4:0,shot5:0,passes:0,fails:0};
 const evil=cfg.seats.map(s=>book[s.r].definition.knowledge);
 const informed=evil.map((k,i)=>k?.evilAllies==='if_evil_primary'&&cfg.seats[i].side==='evil'&&!k.hiddenFromAllies);
 assert.equal(informed.filter(Boolean).length,id===ids[0]?2:3);
 let round=0,known=[];
 const choose=d=>{
   if(d.kind==='activate'&&d.seat===5&&d.title==='Strike'&&d.defaults[0]==='0')r['shot'+d.round]++;
   if(d.kind==='ballot'&&d.options.length===2){
     const fail=d.defaults[0]==='1';
     if(fail)r.fails++;else r.passes++;
     if(informed[d.seat]){
       if(round!==d.round){round=d.round;known=[]}
       for(const other of known){
         r.knownPairs++;if(round<=2)r.pairsEarly++;
         if(other&&fail){r.bothFail++;if(round<=2)r.dualEarly++}
         else if(!other&&!fail)r.neitherFail++;
         else r.oneFail++;
       }
       known.push(fail);
     }
   }
   return d.defaults;
 };
 for(let j=0;j<n;j++){
   round=0;known=[];
   const seed=seedAt(start,j),game=gRun(cfg,seed,{seed,strategy:policy(profile,seed,8),choose});
   assert.equal(+(game.winner==='good'),outcomes[j],tag+'/'+profile+'/'+id+'/'+j);
 }
 assert.equal(r.shot1+r.shot2+r.shot3+r.shot4+r.shot5,row.shots);
 assert.equal(r.bothFail+r.neitherFail+r.oneFail,r.knownPairs);
 assert.equal(r.fails,row.fails);assert.equal(r.fails+r.passes,row.eligible);
 return r;
}
if(!isMainThread)parentPort.on('message',job=>parentPort.postMessage(measure(job)));
async function observe(){
 const data=load('validate'),jobs=data.rows.map(row=>({row,behavior:data.settings[row.tag]})),rows=[];
 const before=Date.now();
 await Promise.all(Array.from({length:+process.env.WORKERS||10},()=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename);
   const next=()=>{const job=jobs.shift();if(job)w.postMessage(job);else{w.terminate();resolve()}};
   w.on('message',x=>{rows.push(x);next()});w.on('error',reject);next();
 })));
 const ordered=data.rows.map(r=>rows.find(x=>r.id===x.id&&r.tag===x.tag&&r.profile===x.profile));
 save('observed.json',{source:data.source,rows:ordered});
 console.log('Validated decisions on',rows.length*data.n,'replays in',Math.round((Date.now()-before)/1000),'seconds');
}
if(isMainThread&&require.main===module)observe().catch(e=>{console.error(e);process.exitCode=1});
