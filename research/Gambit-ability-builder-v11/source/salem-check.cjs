'use strict';
const assert=require('node:assert/strict');
const {makeGame,gRun,roles,V2Catalog}=require('./engine-check.cjs');
const byId=id=>roles.findIndex(r=>r.id===id);
const towns=new Set();
for(let n=5;n<=10;n++){
 const cfg=makeGame(n,'salem-'+n,20001);
 const ids=cfg.seats.flatMap(x=>[x.r,x.extra]).filter(Number.isInteger);
 const civic=ids.filter(x=>x>=85);
 assert.equal(cfg.characterSet,'Salem');assert.equal(new Set(civic).size,n);
 assert.equal(ids.filter(x=>x===byId('vigilante')).length,Number(n>=7));
 civic.forEach(x=>towns.add(x));
 assert.deepEqual(ids.filter(x=>[83,84].includes(x)).sort(),[83,84]);
}
assert.equal(towns.size,15);
const circle=roles[byId('nightbinder')].definition.powers[0];
assert(V2Catalog.validate([{...circle,steps:circle.steps.slice(1)}]).errors.some(s=>s.includes('targets')));
function scenario({veto=false,guard=false,reject=false,trialVotes=0}={}){
 const cfg=makeGame(5,'salem-5',20001),log=[],choices=[];
 const g=gRun(cfg,20001,{seed:20001,log:e=>log.push(e),choose:d=>{
   choices.push(d);
   if(d.kind==='captain')return [reject?'1':'0'];
   if(d.kind==='team'&&d.round===1)return ['1']; // Mina and Theo, Nightbinder off-team
   if(d.kind==='activate'){
    if(d.title==='Call the circle')return [trialVotes?'1':'0'];
    if(d.title==='Post a guard'&&guard||d.title==='Issue a summons'&&trialVotes||d.title==='Test the alibi'&&trialVotes)return ['0'];
    return ['1'];
   }
   if(d.title.startsWith('Authorize this strike?'))return [veto&&d.seat===4?'1':'0'];
   if(d.kind==='target'&&d.title.startsWith('Issue a summons'))return ['4'];
   if(d.kind==='target'&&d.round===1){
     if(d.title.startsWith('Post a guard')){assert(!d.options.some(x=>x.id==='0'));return ['1']}
     if(d.title.startsWith('Call the circle')){assert.deepEqual(d.options.map(x=>x.id).sort(),['0','1']);return ['1']}
   }
   if(d.kind==='vote'&&trialVotes)return d.seat<trialVotes?['4']:[];
   if(d.kind==='nominate')return ['1'];
   return d.defaults;
 }});
 return {g,choices,log};
}
for(const veto of [false,true])for(const guard of [false,true]){
 const {log,choices}=scenario({veto,guard});
 const first=log.filter(e=>e.phase==='Round 1'),votes=first.filter(e=>e.text.startsWith('Authorize this strike?'));
 assert.deepEqual(votes.map(x=>x.to),[[3],[4]]);assert(votes.every(x=>x.text.includes('Theo')));
 assert.equal(first.filter(e=>e.text.includes('attempts a strike against Theo')).length,Number(!veto));
 assert.equal(first.some(e=>e.to==='table'&&/Theo eliminated/.test(e.text)),!veto&&!guard);
 assert(!choices.some(d=>d.round===2&&d.title==='Call the circle'));
 assert(choices.some(d=>d.round===3&&d.title==='Call the circle'));
}
const skip=scenario({reject:true});assert.equal(skip.g.missions,0);
assert.equal(skip.g.uses[83]+skip.g.uses[84],0);
for(const n of [3,4]){
 const {g,choices}=scenario({guard:true,trialVotes:n});
 assert(choices.some(d=>d.kind==='vote'));assert.equal(g.players[4].alive,n===3);
}
console.log('Six civic lineups, legal targets, Evil-only votes, veto, guard, cooldown, skipped missions and trial margin passed.');
