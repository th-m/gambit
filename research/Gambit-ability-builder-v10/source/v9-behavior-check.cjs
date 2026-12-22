'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {profiles,base,normalize,tables,gRun,gTrace,gSnapshot,gCompact,seedAt,policy}=require('./v9-study.cjs');
const read=f=>fs.readFileSync(f,'utf8');
const {gObserver,gChoose,gOtherChoice}=new Function(read('engine.js')+'\n'+read('strategies.js')+'\nreturn {gObserver,gChoose,gOtherChoice}')();
const harder={coordination:25,deduction:'expert',sharing:'open',bluffing:'high',mistakes:20};
const quieter={coordination:0,deduction:'novice',sharing:'secretive',bluffing:'low',mistakes:0};
assert.deepEqual(normalize({coordination:101,deduction:'other',sharing:'none',bluffing:false,mistakes:-1}),base);
assert.deepEqual(normalize(harder),harder);
assert.equal(normalize({mistakes:7}).mistakes,7);
for(const behavior of [base,quieter,harder]){
 const make=(hidden,delivery)=>{
   const player={i:0,side:'good',leader:false,suspicion:[0,.83,0,5],certain:[false,false,false,true],leaderGuess:[0,0,0,0],hidden};
   const metrics={socialClaims:0,socialBluffs:0,socialUpdates:0,socialRevisions:0};
   const o=gObserver(player,'default',['A','B','C','D'],()=>.5,null,metrics,behavior);
   assert.equal(o.belief(3),5);
   const initial=o.belief(1);
   o.listen([{speaker:1,target:2,direction:1,delivery}],[0,1,2,3]);
   const observed=o.belief(2);
   o.result([2],1);assert.equal(o.belief(3),5);
   return {initial,observed,belief:o.belief(2),claim:o.propose([0,1,2,3],true),bluff:o.speak(3,-1)};
 };
 assert.deepEqual(make('evil',1),make('good',1));
 assert(make('evil',.58).observed<make('evil',1.42).observed);
 const evidence=make('evil',1);
 assert.equal(evidence.initial,.83*({expert:1.65,novice:.5,intermediate:1})[behavior.deduction]);
 assert.equal(evidence.bluff,({low:.58,medium:1,high:1.42})[behavior.bluffing]);
}
const decisions=(n,min,max)=>({id:'slot',seat:2,kind:'ballot',round:1,options:Array.from({length:n},(_,i)=>({id:String(i),label:i?'Fail':'Pass'})),min,max,defaults:['1']});
const legal=(d,a)=>{
 assert.equal(a.length,new Set(a).size);
 assert(a.every(k=>d.options.some(o=>String(o.id)===k)),d.title);
 assert(a.length>=d.min&&a.length<=d.max,d.title+' '+JSON.stringify(a)+' min '+d.min+' max '+d.max);
};
for(let n=1;n<=8;n++)for(let min=0;min<=n;min++)for(let max=min;max<=n;max++)for(let size=min;size<=max;size++){
 const d=decisions(n,min,max);
 const original=d.options.slice(0,size).map(o=>o.id);
 const answer=gOtherChoice(d,original,122);
 legal(d,answer);
 if(max>0&&!(n===min))assert.notDeepEqual(answer,original);
}
const pass={kind:'ballot',start:1,end:5,action:'label',label:'Pass',chance:100};
const strategy={preset:'aggressive',rules:[pass],players:{2:{rules:[{...pass,label:'Fail'}]}}};
for(let seed=1;seed<=100;seed++){
 const decide=(seat,choose)=>gChoose({strategy,seed,choose},{...decisions(2,1,1),seat},20);
 assert.deepEqual(decide(1),['0']);assert.deepEqual(decide(2),['1']);
 assert.deepEqual(decide(2,d=>{assert(d.reason.startsWith('Seat rule'));return ['0']}),['0']);
}
console.log('Private clue weighting, fixed known facts, delivery, legal alternatives, seat rules, table rules and manual priority passed.');
let games=0,decisionsChecked=0,mistakes=0;
for(const cfg of tables)for(const p of profiles)for(let j=0;j<12;j++){
 const seed=seedAt(932123,j),s=policy(p,seed,8)||{preset:'default',players:{},rules:[]};
 const deal=gSnapshot({...cfg,behavior:base},seed,s),old=structuredClone(deal);
 delete old.cfg.behavior;
 const baseline=gTrace(deal);assert.deepEqual(gCompact(gTrace(old).choices),gCompact(baseline.choices));
 for(const behavior of [quieter,harder]){
   const active={...cfg,behavior},snapshot=gSnapshot(active,seed,s);
   const replay=JSON.parse(JSON.stringify(snapshot)),automatic=gRun(active,seed,{strategy:policy(p,seed,8),seed});
   const trace=gTrace(replay);
   assert.deepEqual(replay.cfg.behavior,behavior);
   assert.deepEqual(trace.game.winner,automatic.winner);
   assert.deepEqual(trace.game.score,automatic.score);
   assert.deepEqual(trace.game.measures,automatic.measures);
   const compact=gCompact(trace.choices);
   if(p==='random')assert.deepEqual(gCompact(baseline.choices),compact);
   const rerun=gTrace(replay,compact);assert.deepEqual(gCompact(rerun.choices),compact);
   assert.deepEqual(rerun.game.score,automatic.score);
   for(const c of trace.choices){
     const d=c.info;legal(d,c.answer);assert(d.reason);
     for(const k of ['beliefs','allies','leaders','score','P','witness','styles','order'])assert(!(k in d));
     decisionsChecked++;
   }
   const altered=trace.choices.filter(c=>c.info.reason.startsWith('A simulated mistake')).length;
   assert.equal(altered,automatic.measures.behaviorMistakes||0);mistakes+=altered;games++;
 }
}
assert(mistakes>0);
console.log({games,decisionsChecked,mistakes});
