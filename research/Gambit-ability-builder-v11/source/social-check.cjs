// Private reasoning checks plus a replayable, one-decision counterfactual.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {gTrace,gSnapshot,gRun,makeGame,gCompact,profile,roles}=require('./engine-check.cjs');
const {gObserver,runSpecific}=new Function(fs.readFileSync('engine.js','utf8')+'\n'+fs.readFileSync('specific.js','utf8')+'\nreturn {gObserver,runSpecific}')();
const names=['Kit','Jo','Theo','Ada','Mina'];
function seat(side='good'){
 const state={i:0,leader:false,side,suspicion:names.map(()=>0),certain:names.map(()=>false),leaderGuess:names.map(()=>0)};
 const metrics={socialUpdates:0,socialRevisions:0,socialBluffs:0,socialClaims:0,socialSignals:0};
 const log=[];
 const seat=gObserver(state,'default',names,()=>.2,(_,text)=>log.push(text),metrics);
 return {state,metrics,log,seat};
}
{
 const {seat:o,metrics}=seat();
 o.heard(1,2);assert.equal(o.belief(1),0);assert.equal(o.belief(2),0);
 o.report('side',true,[2]);assert(o.belief(1)<0&&o.belief(2)>0);
 assert(o.paired(1,2)&&o.paired(2,1));assert.equal(metrics.socialSignals,1);
 const b=seat().seat;b.heard(3,0);assert(b.belief(3)>0);
 assert.equal(b.belief(2),0);
 const a=seat(),c=seat();
 for(const s of [a,c])s.seat.listen([{speaker:1,target:2,direction:1}],[0,1,2,3,4]);
 assert(a.seat.belief(2)>0);
 a.seat.result([2,4],1);c.seat.result([2,4],0);
 assert(a.seat.belief(1)<c.seat.belief(1));
 assert(a.metrics.socialRevisions>0);
 const e=seat('evil');
 e.state.certain[1]=true;e.state.suspicion[1]=5;
 e.state.certain[2]=true;e.state.suspicion[2]=-5;
 e.seat.listen([{speaker:3,target:1,direction:-1}],[0,1,2,3,4]);
 assert.equal(e.seat.belief(1),5);
 assert.equal(e.seat.propose([0,1,2],false),0);
 const stmt=e.seat.propose([0,1,2],true);
 e.seat.speak(Math.abs(stmt)-1,Math.sign(stmt));
 assert.equal(e.metrics.socialBluffs,1);
 console.log('Paired clues, later corroboration, contradiction, certain allies and deliberate bluff control passed.');
}
// Cross the real report delivery boundary. Hidden variations cannot reach
// the receiver if the delivered answer and named subjects stay the same.
function deliver(what,hidden,apparent,scope,watch=null,extra={}){
 const observers=names.map(()=>seat()),inputs=[];
 const P=names.map((name,i)=>({i,name,side:i>=3?'evil':'good',alive:true,flags:{}}));
 const rec={what,yes:apparent,details:{actual:hidden,sideRestricted:!!watch,watch},verified:hidden,notes:['No','Yes'],scope,origin:1};
 const got=runSpecific({op:'report',value:'v',truth:'apparent',audience:'holder',evidence:'none',...extra},
   {P,ids:[],owner:0,round:1,power:{id:'example'},key:'example',vars:{$v:rec,v:hidden},
    recipients:()=>[0],observers:observers.map((a,i)=>({report(...args){inputs.push([i,...args]);a.seat.report(...args)}}))});
 assert.equal(got,true);
 assert.deepEqual(observers.slice(1).map(a=>a.log),[[],[],[],[]]);
 return {inputs,read:observers[0].seat.belief(1),log:observers[0].log};
}
assert.deepEqual(deliver('side',true,false,[1]),deliver('side',false,false,[1]));
assert(deliver('side',true,false,[1]).read<0);
assert(deliver('side',true,true,[1],null,{truth:'altered'}).read<0);
assert(deliver('fail',true,true,[1]).read>3);
assert(deliver('fail',false,false,[1]).read> -1);
const hidden=deliver('action',true,true,[3,4],'opposing');
assert.deepEqual(hidden,deliver('action',true,true,[2],'opposing'));
assert.deepEqual(hidden.inputs,[[0,'opposition',true,[]]]);
console.log('Apparent and forged reports, private Inspector results and anonymous group activity passed.');
const game=(seed,social=true)=>gSnapshot({...makeGame(8,'starter',seed),social,policy:'mixed'},seed,profile);
{
 const setup=game(20009);setup.cfg.tactics=false;const first=gTrace(setup);
 const index=first.choices.findIndex(d=>d.info.round===1&&d.info.kind==='claim'&&d.info.seat===7);
 assert(index>0);const decision=first.choices[index];
 assert.equal(decision.info.options.find(o=>o.id===decision.answer[0]).label,'Question Bea');
 assert(first.events.some(e=>e.to==='table'&&e.text==='Mina questions Bea.'));
 assert(first.events.some(e=>e.to[0]===7&&e.text.includes('Bluff')&&e.text.includes('Bea')));
 assert(!first.events.some(e=>e.to==='table'&&/Bluff|inclination|Table read|Reconsidering|opponents|suspicion of Evil/.test(e.text)));
 const fixed=gCompact(first.choices.slice(0,index));
 const second=gTrace(setup,[...fixed,{id:decision.id,manual:true,answer:['0']}]);
 assert.deepEqual(gCompact(second.choices.slice(0,index)),fixed);
 assert.deepEqual(first.game.score,[1,3]);assert.deepEqual(second.game.score,[3,2]);
 assert.equal(first.game.winner,'evil');assert.equal(second.game.winner,'good');
 const team=t=>t.choices.find(d=>d.info.kind==='team'&&d.info.round===2).answer;
 assert.deepEqual(team(first),['7','1']);assert.deepEqual(team(second),['2','1']);
 assert.deepEqual(first.game,gRun(setup.cfg,20009));
 console.log('v7 Starter 20009 · Silencing Mina changes Theo’s next team and flips a 1–3 Evil win to a 3–2 Good win.');
}
{
 const setup=game(10),base=gTrace(setup);
 const delivered=base.events.find(e=>e.text.includes('You’ve been tracked.'));
 assert.equal(delivered.to.length,2);
 for(let i=0;i<8;i++){
   const t=gTrace(setup,gCompact(base.choices),'player',i);
   assert(t.events.every(e=>e.to==='table'||e.to.length===1&&e.to[0]===i));
   assert.equal(t.events.some(e=>e.text===delivered.text),delivered.to.includes(i));
   assert(!t.events.some(e=>e.text.includes('Tracking pair')));
 }
 console.log('Tracker notification, public claims and private perspectives passed.');
}
const previous=process.cwd()+'/../../Gambit-ability-builder-v3/source';
if(fs.existsSync(previous+'/engine-check.cjs')){
 const current=process.cwd();process.chdir(previous);const old=require(previous+'/engine-check.cjs');process.chdir(current);
 assert.deepEqual(roles.slice(0,old.roles.length).map(r=>r.id),old.roles.map(r=>r.id));
 for(const preset of ['default','aggressive','conservative','opportunistic','cautious','random'])for(let seed=1;seed<=80;seed++){
   const cfg=game(seed,false).cfg,options={seed,strategy:{...profile,preset}};
   const baseline=old.gRun(cfg,seed,options);
   // The use vector has one slot per catalog role. No added power can fire on a classic table.
   baseline.uses.push(...Array(roles.length-old.roles.length).fill(0));
   const actual=gRun(cfg,seed,options);
   // Compare every original field. v7 also measures attempts and death causes.
   for(const k of Object.keys(actual.measures))if(!Object.hasOwn(baseline.measures,k)){
     assert.match(k,/^(assassin(Attempts|Blocked|Hits|Misses)|strikeDeaths|retaliationDeaths|executionDeaths)$/);
     assert(Number.isInteger(actual.measures[k]) && actual.measures[k]>=0);
     delete actual.measures[k];
   }
   assert.deepEqual(actual,baseline);
   const adaptive=gRun({...cfg,social:true},seed,options);
   if(preset==='random')assert.equal(adaptive.winner,baseline.winner);
 }
 console.log('Classic matches v3 results over 480 cross-preset games, including the random stress control.');
}
