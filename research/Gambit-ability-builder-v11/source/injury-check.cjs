// Replay the actual guide engine with explicit choices, including wound deadlines,
// multiple concurrent injuries, trial evidence, privacy and rescue boundaries.
'use strict';
const assert=require('node:assert/strict');
const {roles,cfgFor,play,V2Catalog:C,gRun,gSnapshot,gTrace,profile}=require('./engine-check.cjs');
const index=id=>roles.findIndex(r=>r.id===id);
const v=index('villager'),m=index('minion'),source=index('guardian'),assassin=index('assassin'),judge=index('judge');
const power=(id,from,steps,props={})=>({...C.newPower(),id,label:id,from,through:from,steps,...props});
const one=()=>C.step('choose',{count:1});
const fatal=n=>({...C.wound('fatal'),duration:n});
const timed=(n=1)=>({type:'nonlethal',severity:1,recovery:'natural',duration:n});
const sprain={type:'nonlethal',severity:1,recovery:'treatment',treatment:'medicine'};
const strike=(n,w,props={})=>power('strike'+n,n,[one(),C.step('strike',{wound:w})],props);
const heal=(n,treatment)=>power('heal'+n,n,[C.step('heal',{treatment,set:'living'})]);
function fixture(powers,props={}){
 const cfg=cfgFor([source,v,v,v,v,v,m,m],2),book=roles.slice();
 book[source]={...book[source],definition:{...book[source].definition,powers}};
 cfg.rules={health:'wounds',...props.rules};
 cfg.seed=props.seed||7;
 if(props.office!=null)cfg.seats[2].office=props.office;
 const out=play(cfg,d=>{
   const override=props.choose?.(d);
   if(override!=null)return override;
   if(d.kind==='ballot')return [0];
   if(d.kind==='vote')return [];
   if(d.kind==='target'&&d.title.includes('choose'))return [1];
 },{roles:book});
 return {...out,t:out.players[1]};
}
const role=(n,id)=>power(id,n,[one(),C.step('prevent')]);
const end=fixture([strike(1,fatal(2))]);
assert(!end.t.alive);assert.equal(end.measures.poisonDeaths,1);
assert.equal(end.measures.woundedMisses,2);
assert(!end.choices.some(d=>d.seat===1&&d.kind==='ballot'&&d.round>1));
assert(end.choices.some(d=>d.seat===1&&d.kind==='captain'&&d.round>1));
const late=fixture([strike(2,fatal(2))]);
assert(late.t.alive);assert.equal(late.t.injuries[0].remaining,1);
const duel=fixture([strike(1,fatal(2)),strike(2,fatal(1))]);
assert(!duel.t.alive);assert.equal(duel.measures.poisonDeaths,1);
for(const deadline of [1,2]){
 const at=fixture([strike(1,fatal(deadline)),heal(1+deadline,'antidote')]);
 assert(at.t.alive);assert.equal(at.measures.healed,1);
 assert.equal(at.t.injuries.length,0);
}
const missed=fixture([strike(1,fatal(1)),heal(3,'antidote')]);
assert(!missed.t.alive);assert(!missed.measures.healed);
const rejected=fixture([strike(1,fatal(2))],{choose:d=>d.kind==='captain'&&[2,3].includes(d.round)?[1]:null});
assert.equal(rejected.measures.rejections,2);
assert(rejected.events.some(e=>e.phase==='Round 5'&&e.text.includes('eliminated.')));
const combo=fixture([strike(1,fatal(2)),strike(1,sprain),heal(2,'medicine')]);
assert(!combo.t.alive);assert.equal(combo.measures.healed,1);
const cure=fixture([strike(1,fatal(2)),strike(1,sprain),heal(2,'antidote')]);
assert(cure.t.alive);assert.equal(cure.t.injuries.length,1);assert.equal(cure.t.injuries[0].treatment,'medicine');
const healed=fixture([strike(1,fatal(2)),strike(1,sprain),heal(2,'medicine'),heal(3,'antidote')]);
assert(healed.t.alive);assert.equal(healed.measures.healed,2);assert.equal(healed.measures.returnsAfterTreatment,1);
const natural=fixture([strike(1,timed(2)),heal(2,'any')]);
assert.equal(natural.measures.recovered,1);assert(!natural.measures.healed);
const either=fixture([strike(1,C.wound('nonlethal')),heal(2,'medicine')]);
assert.equal(either.measures.healed,1);assert(!either.measures.recovered);
assert(!fixture([strike(1,C.wound()),strike(2,timed())]).t.alive);
assert(fixture([strike(1,C.wound()),heal(2,'surgery'),strike(2,timed())]).t.alive);
const injuryDeath=power('retaliate',1,[one(),C.step('strike',{wound:C.wound()})],{event:'self_death',kind:'reaction',through:5,illegal:false});
const retaliation=fixture([strike(1,C.wound()),power('self',2,[C.step('strike',{wound:C.wound(),set:'owner'}),C.step('strike',{wound:C.wound(),set:'owner'})]),injuryDeath]);
assert(!retaliation.t.alive);
assert.equal(retaliation.measures.retaliationDeaths,1);
const woundedHealer=fixture([strike(1,sprain)],{rules:{medic:true,medicSeat:3}});
assert(woundedHealer.t.alive);assert.equal(woundedHealer.measures.healed,1);
const secrets=fixture([strike(1,C.wound()),strike(2,C.wound())],{rules:{health:'secrets'}});
assert.equal(secrets.measures.secretsRevealed,1);assert(!secrets.t.alive);
assert(!fixture([strike(1,C.wound())],{rules:{health:'classic'}}).t.alive);
const trial=fixture([strike(1,C.wound())],{office:judge,choose:d=>d.kind==='vote'?[1]:d.kind==='ballot'&&d.options.length===2?[1]:null});
assert(trial.measures.executions===1);assert(!trial.t.alive);
const crowded=fixture([power('sweep',1,[C.step('strike',{set:'living',wound:C.wound()})])]);
assert.equal(crowded.measures.earlyWoundFinale,1);assert.equal(crowded.missions,1);
const healthy=fixture([power('thin',1,[C.step('choose',{count:6,pool:'other_living'}),C.step('strike')])],{choose:d=>d.kind==='target'?[1,2,3,4,5,6]:null});
assert.equal(healthy.measures.crewSeats,3+2+2);
assert.equal(healthy.measures.earlyWoundFinale,0);
assert.deepEqual(C.probabilities({mode:'decreasing',values:[100,20]},5),[100,80,60,40,20]);
assert.deepEqual(C.probabilities({mode:'increasing',values:[10,100]},10),[10,20,30,40,50,60,70,80,90,100]);
assert.deepEqual(C.probabilities({mode:'custom',values:[100,0,60]},5),[100,0,60,60,60]);
for(const value of [0,100]){
 const custom=fixture([strike(1,sprain,{curve:{mode:'fixed',values:[value]}})]);
 assert.equal(custom.measures.wounds||0,value?1:0);
}
for(const mode of ['fixed','increasing','decreasing','custom']){
 const bad=C.validate([strike(1,sprain,{curve:{mode,values:[999]}})]);
 assert(bad.errors.length);
}
const good=cfgFor([v,v,v,v,v,v,assassin,m],2);
good.seats[2].office=judge;
good.rules={assassinCurve:[0,0,0,0,0],witness:true,witnessSeat:1};
function attempt(seed,disclosure,shield=false,curve=good.rules.assassinCurve){
 const cfg=structuredClone(good);cfg.seed=seed;cfg.rules.assassinCurve=curve;
 if(shield)cfg.seats[3].r=source;
 return play(cfg,d=>{
   if(d.kind==='vote')return [];
   if(d.kind==='ballot')return [0];
   if(d.kind==='team')return [6,1,2,0,3,4,5,7].filter(i=>d.options.some(o=>o.id===String(i))).slice(0,d.max);
   if(d.kind==='decision'&&d.title.includes('Witness'))return [disclosure];
   if(d.kind==='target')return [0];
 });
}
let seen=0,failed=0;
for(let seed=1;seed<=80;seed++){
 const out=attempt(seed,0);
 assert.equal(out.measures.assassinAttempts,1);assert(!out.measures.assassinHits);
 assert.equal(out.measures.trials,1);
 assert(!out.choices.some(x=>x.kind==='final'&&x.seat===6));
 const named=(game,to,part)=>game.events.some(e=>Array.isArray(e.to)&&e.to.includes(to)&&e.text.includes(part));
 if(!out.measures.witnessIDs){
   assert(!named(out,1,'You identified '));failed++;continue;
 }
 seen++;
 const culprit=out.players[6].name;
 assert(named(out,1,'You identified '+culprit));
 assert(!out.events.some(e=>e.to==='table'&&e.text.includes('Witness')));
 const tip=attempt(seed,2);
 assert.equal(tip.measures.witnessTips,1);assert(named(tip,2,'Verified anonymous tip · '+culprit));
 assert(!tip.events.some(e=>e.to==='table'&&e.text.includes('Verified anonymous')));
 const accusation=attempt(seed,1);
 assert(accusation.events.some(e=>e.to==='table'&&e.text.includes('unverified')));
 assert(!named(accusation,2,'Verified anonymous tip'));
 const blocked=attempt(seed,0,true,[100,100,100,100,100]);
 assert.equal(blocked.measures.assassinBlocked,1);assert.equal(blocked.measures.witnessIDs,1);assert.equal(blocked.measures.trials,1);
}
assert(seen&&failed);
for(const mode of ['classic','wounds','secrets']){
 const cfg={...good,rules:{...good.rules,health:mode,medic:true,assassinCurve:[100,80,60,40,20]}};
 for(let seed=1;seed<=60;seed++)assert.deepEqual(gRun(cfg,seed),gTrace(gSnapshot(cfg,seed,profile)).game);
}
console.log('Passed injury, timer, eligibility, healing, trial, retaliation, probabilities, Witness privacy and 180 replay checks.',{seen,failed});
