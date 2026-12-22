'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const api=require('./engine-check.cjs');
const {gRun,gSnapshot,gCompact,gTrace,makeGame,profile}=api;
const {tablesFor,profileNames,policy}=require('./v7-variants.cjs');
const {prepare}=require('./v7-study.cjs').createRunner(api);
const table=id=>prepare(tablesFor(api).find(t=>t.id===id)).cfg;
const {gSabotageRate:rate,gTakeShot:shoot}=new Function(fs.readFileSync('engine.js','utf8')+'\nreturn {gSabotageRate,gTakeShot}')();
for(const p of profileNames.slice(0,5)){
 for(const target of [3,4,5,6]){
  for(const s of [[0,target-1],[target-1,0],[target-1,target-1]])assert.equal(rate(p,'quiet',s,target,false,1,true,3),1);
  assert.equal(rate(p,'mixed',[0,0],target,false,1,true,0),0);
  assert.equal(rate(p,'mixed',[0,0],target,false,2,false,0),1);
  assert.equal(rate(p,'mixed',[0,0],target,true,1,false,0),1);
 }
 assert.equal(shoot(p,20,20,4,0,true,0),true);
 assert.equal(shoot(p,0,40,1,1,true,0),false);
}
const prior=(p,score)=>rate(p,'mixed',score,3,false,1,false,0);
assert(prior('conservative',[1,0])>prior('conservative',[0,0]));
assert(prior('aggressive',[0,0])>prior('conservative',[0,0]));
assert(rate('default','mixed',[0,0],3,false,1,false,2)<prior('default',[0,0]));
assert.equal(shoot('conservative',100,80,0,0,false,0),false);
assert.equal(shoot('conservative',100,25,0,0,false,0),true);
assert.equal(shoot('conservative',100,80,0,1,false,0),true);
assert.equal(shoot('aggressive',100,80,0,0,false,0),true);
console.log('Style, exposure, ending score, multiple thresholds, shot confidence and changing hit curves passed.');
const cfg=table('av-swaps');
const snap=gSnapshot(cfg,2,{...profile,preset:'conservative'}), full=gTrace(snap);
const first=t=>t.choices.filter(x=>x.info.round===1&&x.info.kind==='ballot'&&x.info.options.length===2);
const ballots=first(full);
assert.equal(ballots.length,3);
assert.equal(full.events.filter(e=>e.text.includes('Enough known allies')).length>=2,true);
for(const event of full.events.filter(e=>/Ballot plan|Shot estimate/.test(e.text))){
 assert(Array.isArray(event.to)&&event.to.length===1);
}
for(const b of ballots){
 assert(b.info.planned);assert.equal(b.answer[0],'0');
 for(const k of ['beliefs','allies','leaders','score','P'])assert(!(k in b.info));
}
const fixed=gCompact(full.choices.slice(0,full.choices.indexOf(ballots[0])));
const changed=gTrace(snap,[...fixed,{id:ballots[0].id,manual:true,answer:['1']}]);
assert.equal(first(changed)[0].answer[0],'1');
assert.deepEqual(first(changed).slice(1),ballots.slice(1),'Another simultaneous ballot must be invisible');
const fromOld=structuredClone(snap);delete fromOld.cfg.tactics;
assert.deepEqual(gTrace(fromOld).game,gRun({...cfg,tactics:false},2,{seed:2,strategy:snap.strategy}));
const pass={start:1,end:10,kind:'ballot',action:'label',label:'Pass',chance:100};
const custom={preset:'conservative',rules:[pass],players:{7:{rules:[{...pass,label:'Fail'}]}}};
const forced=first(gTrace(gSnapshot(cfg,2,custom)));
for(const c of forced)assert.equal(c.answer[0],c.info.seat===7?'1':'0');
console.log('Private tactical notes, independent commitments, manual overrides, seat preferences and old snapshots passed.');
// A v8 rewind with the same initial decisions but a different public claim.
const setup=gSnapshot({...makeGame(8,'starter',20125),policy:'mixed'},20125,profile);
const base=gTrace(setup);
const i=base.choices.findIndex(c=>c.info.kind==='claim'&&c.info.seat===6&&c.info.round===1);
assert(i>=0&&base.events.some(e=>e.to==='table'&&e.text==='Leo questions Bea.'));
const silence=gTrace(setup,[...gCompact(base.choices.slice(0,i)),{id:base.choices[i].id,manual:true,answer:['0']}]);
const nextCrew=t=>t.choices.find(c=>c.info.kind==='team'&&c.info.round===2).answer;
assert.notDeepEqual(nextCrew(silence),nextCrew(base));
assert.equal(base.game.winner,'evil');assert.equal(silence.game.winner,'good');
console.log('v8 Starter 20125 · Silencing Leo changes the next crew and reverses the winner.');
let urgent=0,covers=0,shots=0;
for(const id of ['av-both','av-swaps']){
 const c=table(id);
 for(const p of profileNames){
  for(let seed=1;seed<=30;seed++){
   const strategy=policy(p,seed,8)||profile;
   const game=gRun(c,seed,{seed,strategy});
   const m=game.measures;
   assert.equal(m.tacticalUrgent,m.tacticalBlocks);
   assert.equal(m.tacticalShotUses,m.assassinAttempts||0);
   assert(m.tacticalFails<=m.tacticalBallots&&m.tacticalShotUses<=1);
   if(p==='random'){
    const before=gRun({...c,tactics:false},seed,{seed,strategy});
    for(const k of ['winner','score','cause','uses','players'])assert.deepEqual(before[k],game[k]);
   }
   const replay=gTrace(gSnapshot(c,seed,strategy));
   assert.deepEqual(replay.game,game);
   if(id==='av-both'){
     assert(!replay.events.some(e=>/Enough known allies/.test(e.text)&&e.to.includes(7)),'The Minion does not know the Evil seats');
   }
   if(id==='av-swaps'&&p!=='random'){
     for(const x of replay.choices.filter(x=>x.info.branch==='Add a Fail'&&x.answer[0]==='0'))assert.equal(x.info.round,4);
   }
   urgent+=m.tacticalUrgent;covers+=m.tacticalCover;shots+=m.tacticalShotUses;
  }
 }
}
assert(urgent&&covers&&shots);
console.log('420 automatic games matched replays, including '+urgent+' urgent ballots, '+covers+' cover votes and '+shots+' Assassin shots.');
