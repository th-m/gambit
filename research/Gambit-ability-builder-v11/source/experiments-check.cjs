'use strict';
// Standalone simulator checks. Requires the same dist catalog as the study.
// Run from source with node experiments-check.cjs. No browser state or network.
const assert=require('node:assert/strict');
const api=require('./engine-check.cjs');
const {roles,gRun,gSnapshot,gTrace,gCompact}=api;
const {tablesFor,asIds,policy,seedAt}=require('./v7-variants.cjs');
const tables=tablesFor(api),toRole=id=>roles.findIndex(x=>x.id===id);
const config=id=>asIds(tables.find(t=>t.id===id).config,toRole);
function run(cfg,seed,answers=()=>null){
 const events=[],choices=[];
 const game=gRun(cfg,seed,{trace:true,seed,log:e=>events.push(e),choose:q=>{
   const next=answers(q)??q.defaults;
   choices.push({...q,next});
   return next.map(String);
 }});
 return {game,metrics:game.measures,events,choices,visible:events.filter(e=>e.to==='table').map(e=>e.text)};
}
const accept=q=>q.kind==='captain'?['0']:null;
const privateScan=e=>e.text.includes(' reads as ');
const test=(name,callback)=>{callback();console.log('PASS · '+name)};
test('Closed gates and skipped missions',()=>{
 for(const id of ['sh-scan','sh-crew','sh-deputy','sh-orders','ww-scan','hollow-strike','salem-facts']){
   const {game,metrics,choices}=run(config(id),24,q=>q.kind==='captain'?['1']:null);
   const cfgExpected=config(id).rules.rounds===10?6:3;assert.equal(game.missions,0);
   assert.equal(metrics.rejections,cfgExpected);
   assert.equal(metrics.proposalLosses,cfgExpected*3);
   for(const metric of ['eligibleElections','mandates','investigations','crewVotes','scans','hunts','nightDisclosures','dayVotes','quietOrders','openOrders'])
     assert(!metrics[metric],id+' · '+metric);
   assert(!choices.some(q=>q.kind==='ballot'||q.kind==='team'));
 }
});
test('Investigation and crew vote after actual mission failures only',()=>{
 const fail=q=>q.kind==='captain'?[0]:q.kind==='ballot'&&q.options.length===2?[1]:
   q.kind==='team'?q.options.map(o=>o.id).sort((a,b)=>b-a).slice(0,q.max):null;
 const scan=run(config('sh-scan'),1,fail);
 assert.equal(scan.metrics.investigations,1);
 assert.equal(scan.events.filter(privateScan).length,1);
 assert.deepEqual(scan.events.find(privateScan).to,[0]);
 assert(scan.events.findIndex(privateScan)>scan.events.findIndex(e=>e.text.startsWith('Fail ·')));
 const veto=run(config('sh-crew'),1,q=>q.title.startsWith('Approve this crew')?[1]:fail(q));
 assert.equal(veto.metrics.failed,2);assert.equal(veto.metrics.crewVotes,3);
 assert.equal(veto.metrics.mandates,undefined);
 assert(veto.choices.filter(q=>q.title.startsWith('Approve this crew')).every(q=>q.round===3));
 const yes=run(config('sh-crew'),1,q=>q.title.startsWith('Approve this crew')?(q.seat===0?[0]:[2]):fail(q));
 assert(yes.metrics.crewApprovals>=1);
});
test('Joint elections check only the selected office after two failures',()=>{
 const cfg=config('sh-deputy');
 const seat=cfg.seats.findIndex(p=>roles[p.r].id==='usurper');
 let grants=0,legitimate=0;
 for(let i=1;i<=90;i++){
   const answer=q=>{
     if(q.title==='Nominate a deputy'&&q.seat!==seat)return [seat];
     if(q.kind==='ballot'&&q.options.length===2)return [1];
     if(q.kind==='team')return q.options.map(o=>o.id).sort((a,b)=>b-a).slice(0,q.max);
     return accept(q);
   };
   const a=run(cfg,i,answer),b=run(config('sh-joint'),i,answer);
   const team=a.choices.find(q=>q.title==='Nominate a deputy'&&q.round===3);
   assert(team);
   if(team.seat===seat){assert(b.metrics.mandates);legitimate++}
   else {assert(a.metrics.mandates);grants++}
   assert(a.events.filter(e=>e.text.startsWith('A team victory claim')).every(e=>e.to[0]===seat));
   assert.equal(a.game.missions,b.game.missions);
   assert((a.metrics.mandates||0)<=1);
 }
 assert(grants&&legitimate);
});
test('Private orders, joint term limits, public counts, no extra ratification',()=>{
 const cfg=config('last-orders');cfg.rules.termLimits=true;
 const a=run(cfg,7,q=>q.title==='Which orders did you see?'?[q.options.length===5?0:2]:accept(q));
 assert(a.metrics.disputes>0);
 assert.equal(a.metrics.nextVotes,a.game.missions-1);
 assert(!a.choices.some(q=>q.title.startsWith('Ratify')));
 const draws=a.choices.filter(q=>q.title==='Discard one order'),passes=a.choices.filter(q=>q.title==='Select the order');
 const nominees=a.choices.filter(q=>q.title==='Nominate a deputy');
 assert.equal(draws.length,a.game.missions);assert.equal(passes.length,draws.length);
 for(const [k,hand] of draws.entries()){
   assert.equal(hand.options.length,3);assert.equal(passes[k].options.length,2);
   assert.deepEqual(hand.options.filter(o=>o.id!==hand.next[0]).map(o=>o.label),passes[k].options.map(o=>o.label));
   if(k>0){
     assert(!nominees[k].options.some(o=>Number(o.id)===passes[k-1].seat));
     assert(!nominees[k].options.some(o=>Number(o.id)===draws[k-1].seat));
   }
 }
 const plain=run(config('sh-orders'),5,accept);
 const reports=plain.events.filter(e=>e.text.startsWith('Voluntary mission powers'));
 assert.equal(reports.length,plain.game.missions);
 assert(reports.every(e=>e.text.includes('0 distinct players')));
 assert.equal(reports.filter(e=>e.to==='table').length,plain.metrics.openOrders||0);
 assert.equal(reports.filter(e=>Array.isArray(e.to)&&e.to.length===1).length,plain.metrics.quietOrders||0);
 assert(!a.visible.some(t=>/Discard one order|Select the order|Which orders did you see/.test(t)));
});
test('Investigator reads one private apparent side per played mission, including repeats',()=>{
 const a=run(config('ww-scan'),8,q=>{
   if(q.title.startsWith('Apparent side · choose'))return [7];
   return accept(q);
 });
 assert.equal(a.metrics.scans,a.game.missions);
 assert.equal(a.metrics.repeatScans,a.game.missions-1);
 assert(a.events.filter(privateScan).every(e=>e.to[0]===0&&e.text.endsWith('as Evil.')));
 assert(!a.visible.some(t=>t.includes('reads as')||t.startsWith('Evidence')));
 assert.equal(a.metrics.trials,0);
});
test('Unanimity, rotating speakers and rest after veto, no rejected proposal as a night',()=>{
 const cfg=config('ww-hunt');cfg.rules.packRest=true;
 const a=run(cfg,12,q=>{
   if(q.kind==='team')return q.options.map(o=>o.id).sort((a,b)=>a-b).slice(0,q.max);
   if(q.title.startsWith('Authorize the pack strike'))return q.seat===6?[]:[0];
   if(q.kind==='ballot')return [0];
   return accept(q);
 });
 assert.equal(a.metrics.hunts,2);
 assert.equal(a.metrics.huntVetoes,2);
 assert.equal(a.metrics.restNights,1);assert(!a.metrics.nightHits);
 assert.deepEqual(a.choices.filter(q=>q.title.startsWith('Propose one outsider')).map(q=>[q.round,q.seat]),[[1,5],[3,6]]);
 assert(!a.visible.some(t=>t.includes('Your pack')||t.includes('Authorize the pack strike')));
});
test('Guard rotation, independent healer charges, living-majority day votes',()=>{
 const cfg=config('hollow-strike');delete cfg.rules.victory;
 const a=run(cfg,6,q=>{
   if(q.kind==='team')return q.options.map(o=>o.id).sort((a,b)=>a-b).slice(0,q.max);
   if(q.title.startsWith('Authorize the pack strike')||q.title.startsWith('Tonight’s target')||q.title.startsWith('Use your independent strike'))return [0];
   if(q.title.startsWith('Day vote'))return [];
   if(q.title==='Choose your strike target')return [7];
   return accept(q);
 });
 assert.equal(a.metrics.healerStrikes,1);assert.equal(a.metrics.rescues,1);
 assert(!a.metrics.dayVerdicts);
 const guards=a.choices.filter(q=>q.title.startsWith('Guard another player'));
 assert(guards.length>1);
 for(let k=1;k<guards.length;k++)assert(!guards[k].options.some(o=>o.id===guards[k-1].next[0]));
 for(const n of [4,5]){
   const g=run({...config('ww'),rules:{dayVote:true}},1,q=>q.title.startsWith('Day vote')?q.round===1&&q.seat<n?[0]:[]:accept(q));
   assert.equal(g.metrics.dayVerdicts||0,n>4?1:0);
   assert.equal(g.game.players[0].alive,n<=4);
 }
});
test('All Salem players get private safe facts and can spend them even on a veto',()=>{
 const cfg=config('salem-facts');
 const grouped=new Map();
 for(const p of gRun(cfg,77,{dealOnly:true}).players){
   const facts=p.knowledge.find(t=>t.startsWith('Private statements'));
   assert(facts&&!/leader|good|evil|nightbinder/i.test(facts));
   if(!grouped.has(facts))grouped.set(facts,[]);
   grouped.get(facts).push(p);
 }
 for(const group of grouped.values()){
   assert.equal(new Set(group.map(p=>p.side)).size,2);
   assert(new Set(group.map(p=>p.r)).size>=2);
 }
 const a=run(cfg,22,q=>{
   if(q.title.startsWith('Authorize this strike'))return [1];
   if(q.title.startsWith('Expose one fact'))return [1];
   return accept(q);
 });
 assert.equal(a.metrics.nightDisclosures,8);assert(!a.metrics.nightHits);
 assert.equal(a.visible.filter(t=>t.startsWith('Disclosures')).length,1);
 assert.equal(a.choices.filter(q=>q.title.startsWith('Expose one fact')).length,8);
 const b=run(cfg,22,q=>q.title.startsWith('Expose one fact')?[]:accept(q));
 assert(!b.metrics.nightDisclosures);
});
test('Marshal remains separate from secret leadership. Public and hidden nominations spend once.',()=>{
 for(const mode of ['hidden','public'])for(let k=1;k<40;k++){
   const cfg=config('badges-7-3-'+mode);
   const a=run(cfg,k,q=>{
     if(q.title.startsWith('Use the Marshal'))return [0];
     if(q.title.startsWith('Nominate the next captain'))return [1];
     if(q.kind==='captain'&&q.round===2)return [1];
     if(q.kind==='activate'||q.kind==='final')return [1];
     return accept(q);
   });
   assert.equal(a.game.players[0].leader,false);
   assert.equal(a.metrics.marshalNominations,1);
   assert.equal(a.metrics.marshalNominee1,1);
   assert.equal(a.visible.some(t=>t.includes('is the Good Marshal')),mode==='public');
   const i=a.visible.findIndex(t=>t.includes(' nominates '));
   assert(a.visible.slice(i+1).find(t=>t.startsWith('Proposed captain')).includes(a.game.players[1].name));
 }
});
test('Automatic, director and replay results agree across experiment configurations',()=>{
 let n=0;
 for(const t of tables.filter(t=>/^(ww|sh|hollow|badges|salem|last)/.test(t.id))){
   const cfg=asIds(t.config,toRole);
   for(let i=0;i<12;i++){
     const seed=seedAt(20001,i),strategy=policy(i%2?'mixed':'default',seed,cfg.seats.length);
     const snap=gSnapshot(cfg,seed,strategy||api.profile);
     const trace=gTrace(snap),game=gRun(cfg,seed,{seed,strategy});
     assert.deepEqual(trace.game,game,t.id+' trace');
     assert.deepEqual(gTrace(snap,gCompact(trace.choices),'director').game,game,t.id+' replay');
     n++;
   }
 }
 console.log('Matched games ·',n);
});
