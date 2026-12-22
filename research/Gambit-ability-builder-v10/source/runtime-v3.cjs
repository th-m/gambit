// Standalone regression tests for the composable character mechanics.
// Run after bun build.ts. Each scenario defines powers through the editor palette.
'use strict';
const assert=require('node:assert/strict');
const {roles,cfgFor,play,gRun,gTrace,gCompact,profile,V2Catalog:C}=require('./engine-check.cjs');
const step=C.step;
const power=(label,steps,props={})=>({...C.newPower(),id:label,label,steps,...props});
const target=(pool='other_living',draw=0)=>step('choose',{pool,count:1,draw});
const notify=message=>step('notify',{message,audience:'holder'});
const resource=(value,amount=1)=>step('resource',{value,amount,set:value==='inherit'?'victims':'targets'});
const limit=(uses,sharedPool=null)=>({uses,sharedPool,skipRounds:0});
const trigger=(event,props={})=>({event,kind:'reaction',illegal:false,...props});
const strike=(shields=1)=>power('Strike',[target(),step('strike',{shields})]);
const probe=(label='Probe',props={})=>power(label,[notify('Report '+label)],props);
const claim=(value,event='mission_reveal',props={})=>power('Claim',[step('victory',{value})],trigger(event,props));
const events=(g,re)=>g.events.filter(e=>re.test(e.text));
const team=(d,first)=>[...new Set([first,0,1,2,3,4])].filter(i=>d.options.some(o=>o.id===String(i))).slice(0,d.min);
function fixture(){
 const cfg=cfgFor([0,1,2,3,4]);cfg.leaders={good:0,evil:3};
 const book=Array.from({length:8},(_,i)=>({id:'test-'+i,name:'Test '+i,definition:{
   identity:{slot:'character'},knowledge:{evilAllies:'if_evil_primary'},powers:[],ballot:'free'}}));
 const set=(r,...powers)=>{
   assert.deepEqual(C.validate(powers).errors,[]);
   book[r].definition.powers=powers;
 };
 function run(input=()=>{},settings={}){
   return play(cfg,d=>input(d)??(d.kind==='ballot'?[0]:d.kind==='team'?team(d,1):d.kind==='target'?[1]:undefined),{roles:book,...settings});
 }
 return {book,cfg,run,set};
}
{
 const {book,cfg,run,set}=fixture();
 cfg.seats[0].extra=5;cfg.seats[0].objective=6;cfg.seats[0].office=7;
 set(0,probe('Primary'));
 set(5,...structuredClone(roles.find(r=>r.name==='Seer').definition.powers),probe('Second'));
 set(7,probe('Office'));
 set(6,strike());
 book[6].definition.goal={allOf:['own_leader_alive','elected_captain']};
 book[7].definition.goal={allOf:['enemy_leader_dead']};
 book[4].definition.knowledge={hiddenFromAllies:true,evilAllies:'never'};
 const dealt=[],before=structuredClone(book);
 const preview=gRun(cfg,cfg.seed,{dealOnly:true,roles:book,onDeal:d=>dealt.push(d)});
 const allies=dealt.find(d=>d.what==='allies'&&d.owner===3);
 assert.deepEqual(allies.scope,[]);assert.deepEqual(allies.hidden,[4]);
 assert.ok(!dealt.some(d=>d.what==='allies'&&d.owner===4));
 assert.deepEqual(dealt.find(d=>d.what==='visible_evil').scope,[3,4]);
 assert.ok(!preview.players[3].knowledge.join(' ').includes(preview.players[4].name));
 const g=run();
 assert.equal(g.uses[6],0);
 assert.deepEqual(g.objectives.map(o=>[o.r,o.seat,o.won]),[[7,0,false],[6,0,true]]);
 for(const label of ['Primary','Second','Office'])assert.deepEqual(events(g,new RegExp('Report '+label)).map(e=>e.to),[[0]]);
 assert.deepEqual(book,before);
}
console.log('Hidden allies, independent Seer information, three power slots and separate goals passed.');
for(const inherited of [false,true]){
 const {set,run}=fixture();
 if(inherited){
  set(0,strike());
  set(2,power('Inherit',[resource('inherit')],trigger('after_elimination')));
 }else set(0,power('Steal',[target(),resource('steal')]));
 set(1,probe('Borrowed',{from:inherited?2:1}));
 const g=run(),recipient=inherited?2:0;
 assert.equal(g.players[1].alive,!inherited);
 assert.deepEqual(events(g,/Report Borrowed/).map(e=>[e.phase,e.to]),[['Round 2',[recipient]]]);
 assert.equal(g.uses[1],1);
 assert.ok(!events(g,/Borrowed|Stole|Inherited/).some(e=>e.to==='table'));
}
for(const excluded of [limit('each_event'),limit(1,'paired')]){
 const {set,run}=fixture();
 set(0,power('Steal',[target(),resource('steal')]));
 set(1,probe('Borrowed',{limit:excluded}));
 const g=run();
 assert.ok(events(g,/Report Borrowed/).every(e=>e.to[0]===1));
 assert.equal(events(g,/Stole /).length,0);
}
for(const action of ['give','take']){
 const {set,run}=fixture();
 set(0,power('Trade',[target(),resource(action)]),probe('Local'));
 set(1,probe('Remote'));
 const g=run();
 assert.equal(events(g,/Report Local/).length,action==='give'?0:2);
 assert.equal(events(g,/Report Remote/).length,action==='give'?2:0);
 assert.ok(events(g,/ charge ·/).every(e=>Array.isArray(e.to)&&e.to.length===1));
}
{
 const {run,set}=fixture();
 set(0,probe(),power('Recover',[resource('recover')],trigger('mission_reveal')));
 assert.equal(events(run(),/Report Probe/).length,2);
 set(0,probe(),power('Recover',[resource('recover',2),notify('Paid')],trigger('mission_reveal')));
 assert.equal(events(run(),/Paid/).length,0);
}
for(const n of [1,2]){
 const {run,set}=fixture();set(0,strike());
 set(1,probe('Reserve',{from:2,limit:limit(n)}),power('Survive',[resource('spend',2),step('prevent',{value:'hit'})],trigger('unblocked_mission_strike')));
 const g=run();assert.equal(g.players[1].alive,n===2);
 assert.equal(events(g,/Report Reserve/).length,0);
}
console.log('Ability relocation, inheritance, shared/unbounded exclusions, charge conservation, recovery and cost gating passed.');
{
 const {set,run}=fixture();
 set(2,claim('team','captain_elected',{unlock:{track:'failures',atLeast:2}}));
 const fail=d=>d.kind==='team'?team(d,3):d.kind==='ballot'?[1]:undefined;
 const g=run(fail);
 assert.equal(g.cause,'byClaim');assert.equal(g.winner,'good');assert.equal(g.score[1],3);
 assert.deepEqual(events(g,/sealed until/).map(e=>[e.phase,e.to]),[['Round 3',[2]]]);
 assert.equal(run().uses[2],0);
 set(1,claim('opponent'));
 assert.equal(run(fail).cause,'byScore');
 set(1,claim('personal'));
 assert.ok(run(fail).objectives.some(o=>o.r===1&&o.seat===1&&o.won&&o.claim));
 set(4,strike());
 const leader=run(d=>d.kind==='target'?[0]:fail(d));
 assert.equal(leader.cause,'byLeader');assert.equal(leader.winner,'evil');
}
{
 const {set,run}=fixture();
 set(0,power('Ratify',[step('ratify')],trigger('team_proposed',{seat:'on'})));
 const g=run(d=>d.kind==='decision'?[1]:undefined);
 assert.equal(g.choices.filter(d=>d.round===1&&d.kind==='team').length,2);
 assert.equal(g.choices.filter(d=>d.round===1&&d.kind==='captain').length,10);
 assert.equal(g.choices.filter(d=>d.round===1&&d.kind==='ballot').length,2);
 assert.equal(events(g,/proposed team was rejected/).length,1);
 assert.equal(run(d=>d.kind==='captain'?[1]:undefined).uses[0],0);
}
for(const forced of [false,true]){
 const {set,run}=fixture();
 set(0,power('Recast',[step('recast',{set:'team'})],trigger('ballots_locked',{seat:'on'})));
 set(2,power('Again',[step('recast',{set:'team'})],trigger('ballots_locked')));
 if(forced)set(3,power('Bind',[step('ballot',{value:'force_pass'})]));
 const g=run(d=>d.kind==='team'?team(d,3):d.title==='Recast mission ballot'?[1]:undefined);
 assert.equal(g.choices.filter(d=>d.title==='Recast mission ballot').length,forced?1:2);
 assert.equal(g.score[1],forced?0:1);
}
console.log('Election gates, claim priorities, rejected proposals, late revotes and immutable forced ballots passed.');
{
 const {set,run}=fixture();
 set(1,power('Ward',[step('ward')],trigger('deal',{kind:'passive_modifier'})));
 for(const i of [0,2])set(i,power('Target',[target(),notify('Chosen')]));
 const check=(g,i)=>g.choices.find(d=>d.kind==='target'&&d.seat===i).options.some(o=>o.id==='1');
 assert.ok(check(run(),0));assert.ok(!check(run(),2));
 assert.ok(!check(run(d=>d.kind==='team'?team(d,2):undefined),0));
}
for(const n of [1,2]){
 const {set,run}=fixture();set(0,strike(2));
 for(const i of [2,3].slice(0,n))set(i,power('Shield',[target(),step('prevent',{value:'direct'})]));
 set(1,power('Attacker',[target('attacker')],trigger('unblocked_mission_strike')));
 const g=run();assert.equal(g.players[1].alive,n===2);
 if(n===1)assert.deepEqual(g.choices.find(d=>d.seat===1&&d.kind==='target').options.map(o=>o.id),['0']);
}
{
 const {set,cfg,book}=fixture();
 set(0,power('Draw',[target('other_living',2),notify('Watch')]));
 set(1,power('Steal',[target(),resource('steal')]));
 set(3,probe(),claim('team','captain_elected'));
 set(4,power('Recast',[step('recast',{set:'team'})],trigger('ballots_locked')));
 const draws=new Set();
 for(let seed=1;seed<=50;seed++){
   const setup={cfg:{...cfg,tactics:true},book,seed,strategy:profile},trace=gTrace(setup);
   const ids=trace.choices.map(c=>c.info).find(d=>d.kind==='target'&&d.branch==='Draw')?.options.map(o=>o.id);
   if(ids){assert.equal(new Set(ids).size,2);assert.ok(!ids.includes('0'));draws.add(ids.sort().join('/'))}
   assert.deepEqual(trace.game,gRun(cfg,seed,{roles:book}));
   assert.deepEqual(gTrace(setup,gCompact(trace.choices)).game,trace.game);
 }
 assert.equal(draws.size,6);
}
console.log('Mission targeting, stacked shields, attacker selection, shortlists and 50 deterministic replays passed.');

// Also test the built records. A palette fixture alone cannot catch a missed
// event binding, an incorrectly typed seat, or a shared pool in the catalog.
const index=id=>{
 const r=roles.findIndex(x=>x.id===id);
 assert.ok(r>=0,'Missing '+id+'. Run bun build.ts first.');
 return r;
};
const gameFor=(...ids)=>cfgFor(ids.map(index));
{
 const cfg=gameFor('chancellor','villager','villager','sleeper','insider');
 const g=play(cfg,d=>d.kind==='decision'?[1]:undefined);
 assert.equal(g.uses[index('chancellor')],9);
 assert.equal(events(g,/reveals the office of Chancellor/).length,1);
 assert.equal(g.measures.rejections,3);
 assert.equal(g.missions,0);
 assert.equal(events(g,/No Evil allies are visible/)[0].to[0],4);
}
{
 const cfg=gameFor('censor','villager','villager','usurper','insider');
 cfg.seed=2;
 const g=play(cfg,d=>d.kind==='team'?team(d,d.seat===4?3:4):d.kind==='ballot'?[d.round<3?1:0]:undefined);
 assert.deepEqual(g.score,[3,2]);assert.equal(g.winner,'evil');assert.equal(g.cause,'byClaim');
 assert.deepEqual(events(g,/sealed until/).map(e=>[e.phase,e.to]),[['Round 4',[3]]]);
 assert.deepEqual(g.choices.filter(d=>d.title==='Recast mission ballot').map(d=>d.round),[3,3]);
}
for(const role of ['survivor','martyr','pickpocket']){
 const cfg=gameFor('villager',role,'villager','assassin','insider');
 const g=play(cfg,d=>d.kind==='team'&&d.round===1?[3]:d.kind==='target'?[d.seat===3?1:3]:undefined);
 assert.ok(g.players[1].alive);
 if(role==='survivor')assert.ok(g.objectives.some(o=>o.seat===1&&o.claim&&o.won));
 if(role==='martyr')assert.deepEqual(events(g,/reads as Evil/).map(e=>e.to),[[1]]);
 if(role==='pickpocket')assert.equal(events(g,/Lift a charge · No eligible/).length,1);
}
console.log('Built Sleeper, Insider, Chancellor, Censor, Usurper and reactive strike presets passed.');
