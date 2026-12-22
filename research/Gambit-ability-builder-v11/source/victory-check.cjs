'use strict';
const assert=require('node:assert/strict');
const api=require('./engine-check.cjs');
const {gRun,gSnapshot,gBatch,gTrace,gCompact,roles,profile,makeGame}=api;
const {tablesFor,asIds}=require('./v7-variants.cjs');
const tables=tablesFor(api);
const find=id=>asIds(tables.find(t=>t.id===id).config,name=>roles.findIndex(r=>r.id===name));
const simulate=(game,seed,rules)=>gRun({...game,rules},seed);
const exclusive={objectives:{renegade:'exclusive'},priority:['objective','leader','claim','points']};
async function main(){
 const b=find('badges-7-3'),g=find('av-curve'),ww=find('hollow-both');
 let met=0,changed=0,priority=0,lock=0,claimWins=0,independent=0;
 for(let i=1;i<=500;i++){
   const basic=simulate(b,i,{renegadeEasy:true});
   const goal=basic.objectives.find(x=>roles[x.r].id==='renegade');
   if(goal.won){
     met++;
     const r=simulate(b,i,{renegadeEasy:true,...exclusive});
     assert.equal(r.winner,'individual');
     assert.equal(r.cause,'byObjective');
     assert.equal(r.teamWinner,basic.winner);
     assert.equal(r.objectives.find(x=>x.r===goal.r).won,true);
     const ach=simulate(b,i,{renegadeEasy:true,objectives:{renegade:'achievement'}}).objectives.find(x=>x.r===goal.r);
     assert(ach.completed&&!ach.won);
     const need=simulate(b,i,{renegadeEasy:true,objectives:{renegade:'team'}}).objectives.find(x=>x.r===goal.r);
     assert.equal(need.won,goal.side===basic.winner);
     assert(need.completed);
     independent+=+(basic.winner!==goal.side);
   }
   const normal=simulate(g,i,g.rules),points=simulate(g,i,{...g.rules,priority:['points']});
   assert.equal(points.winner,normal.byPoints);
   priority+=+(points.winner!==normal.winner);
   const deferred=simulate(ww,i,{...ww.rules,victory:{parity:{time:'final',lock:true}},priority:['parity']});
   const recheck=simulate(ww,i,{...ww.rules,victory:{parity:{time:'final',lock:false}},priority:['parity']});
   const now=simulate(ww,i,{...ww.rules,victory:{parity:{time:'immediate',lock:false}},priority:['parity']});
   if(now.cause==='byParity'){
     assert.equal(now.winner,'evil');
     assert(now.missions<=deferred.missions);
     assert.equal(deferred.cause,'byParity');
   }
   lock+=+(deferred.cause!==recheck.cause);
   changed+=+(now.missions<deferred.missions);
   const sh=simulate(find('sh-base'),i,{victory:{claim:{time:'immediate',lock:true}}});
   if(sh.cause==='byClaim'){claimWins++;assert.equal(sh.winner,'evil');assert(sh.measures.failed>=2)}
 }
 // Force the brief's parity example: 3 villagers, 2 wolves. A unanimous
 // hunt reaches parity, then the survivors convict one wolf at the hearing.
 const villager=roles.findIndex(r=>r.id==='villager'),wolf=roles.findIndex(r=>r.id==='minion');
 const five=api.cfgFor([villager,villager,villager,wolf,wolf],2);
 const resolve=(time,locked)=>gRun({...five,rules:{hunt:true,dayVote:true,priority:['parity','pack'],victory:{parity:{time,lock:locked},pack:{time:'round',lock:false}}}},1,{choose:d=>{
   if(d.kind==='captain')return ['0'];
   if(d.kind==='team')return [d.options.find(o=>+o.id<3).id];
   if(d.kind==='decision')return [d.round===1?'0':'1'];
   if(d.kind==='vote')return [d.round===1?'3':'4'];
   return d.defaults;
 }});
 const atOnce=resolve('immediate',false),kept=resolve('round',true),later=resolve('round',false);
 assert.equal(atOnce.cause,'byParity');assert.equal(atOnce.measures.dayVotes,undefined);
 assert.equal(kept.cause,'byParity');assert.equal(kept.measures.dayVotes,1);
 assert.equal(later.cause,'byPack');assert.equal(later.measures.dayVotes,2);
 lock+=+(kept.winner!==later.winner);
 console.log({met,independent,priority,changed,claimWins,lock});
 assert(met&&priority&&changed&&independent&&claimWins&&lock);
 const snapshot=gSnapshot({...b,rules:{renegadeEasy:true,...exclusive}},7001,profile);
 const out=await gBatch(snapshot,500,()=>{},new AbortController().signal,false);
 assert.equal(out.good+out.evil+out.individual,500);assert(out.individual>0);
 for(let seed=1;seed<30;seed++){
   const setup={...snapshot,seed};
   const trace=gTrace(setup);assert.deepEqual(gTrace(setup,gCompact(trace.choices),'director').game,trace.game);
 }
 console.log('Overall victories, exclusive scoring, achievements, lock vs recheck, immediate elections, priority, replay and batch totals passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
