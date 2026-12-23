/* Run with Node from this directory after bun build.ts. No hosted resources. */
'use strict';
const assert=require('node:assert/strict');
const {roles,play,cfgFor,V2Catalog:C,gRun,gSnapshot,gTrace,gCompact,profile}=require('./engine-check.cjs');
const step=C.step;
const messages=(g,re)=>g.events.filter(e=>re.test(e.text));
const options=(d,prefer)=>prefer.filter(k=>d.options.some(o=>o.id===String(k))).slice(0,d.max);
const team=[7,6,1,2,3,4,5,0];
const wantPower=(j,steps,props={})=>Object.assign(C.newPower(),{id:'test-'+j,steps},props);
const withPowers=(index,...powers)=>{
  assert.deepEqual(C.validate(powers).errors,[]);
  const book=structuredClone(roles);book[index].definition.powers=powers;return book;
};
const seats=cfgFor([22,20,20,55,20,31,31,31],3);
function watch({n=2,observed='next',delivered='now',missed='next',skip=0,early=false,from=1,stock=false}={}){
 const p=wantPower(1,[step('choose',{count:n,save:'circle'}),step('observe',{set:'circle',when:observed,round:4,missed,save:'occurred'}),step('report',{value:'occurred',when:delivered,round:4,evidence:'positive_result'})],{from,through:Math.max(2,from)});
 return play(seats,d=>{
  if(d.kind==='team')return options(d,team);
  if(d.kind==='captain'&&d.round===skip)return [1];
  if(d.kind==='target'&&d.seat===0)return [1,2,3,4].slice(0,n);
  if(d.kind==='activate'&&d.seat===3)return [d.round===(skip===2?3:2)?0:1];
  if(early&&d.kind==='ballot')return [0];
 },{roles:stock?roles:withPowers(22,p)});
}
const read=g=>messages(g,/the watched group/);
assert.deepEqual(read(watch()),read(watch({stock:true})));
for(const n of [2,3,4]){
 const g=watch({n,delivered:'round'}),r=read(g);
 assert.equal(g.uses[22],1);assert.equal(r.length,1);
 assert.deepEqual(r[0],{phase:'Round 4',to:[0],text:'Round 2 · '+(n>=3?'Yes · Someone':'No · Nobody')+' in the watched group chose a power.'});
 assert.equal(messages(g,/Confirmed mission activity in round 2/).length,+(n>=3));
}
assert.equal(read(watch({n:4,observed:'round'}))[0].text,'No · Nobody in the watched group chose a power.');
assert.equal(read(watch({n:4,from:4}))[0].phase,'Round 5');
for(const missed of ['next','expire','notify']){
 const g=watch({n:4,skip:2,missed});
 assert.equal(g.uses[22],1);
 assert.equal(read(g).length,+(missed==='next'));
 if(missed==='next')assert.equal(read(g)[0].phase,'Round 3');
 assert.equal(messages(g,/No mission took place in round/).length,+(missed==='notify'));
}
const early=watch({n:4,delivered:'round',early:true});
assert.equal(read(early).length,0);
assert.equal(messages(early,/game ended before delivery/).length,1);
console.log('Crosswind · blank vs preset, 2/3/4 targets, observation vs delivery, delayed activation, skips and expiry passed');
for(const ans of [0,1,2,-1]){
 const game=play(cfgFor([48,20,20,31,31]),d=>{
  if(d.kind==='target')return [1];
  if(d.kind==='decision'){assert.equal(d.seat,1);return ans<0?[]:[ans]}
 });
 assert.equal(messages(game,[/Predicts Pass/,/Predicts Fail/,/Declines to predict/,/No reply/][ans<0?3:ans]).filter(e=>e.to==='table').length,1);
 assert.equal(messages(game,/prediction was/).length,+(ans===0||ans===1));
}
console.log('Herald · Pass, Fail, Decline, timeout passed');
const writ=cfgFor([7,20,20,20,20,31,31,31],3);
const writChoice=d=>{
 if(d.kind==='team')return options(d,[0,7,6,1,2,3,4,5]);
 if(d.kind==='target'&&d.seat===0)return [2];
};
for(const ans of [0,1,-1]){
 const game=play(writ,d=>d.kind==='decision'?ans<0?[]:[ans]:writChoice(d));
 assert.equal(game.players[2].alive,ans!==0);
 assert.equal(game.choices.filter(d=>d.kind==='decision').length,1);
 assert.equal(game.choices.find(d=>d.kind==='decision').round,2);
 assert.deepEqual(messages(game,/warrant bears/).map(e=>e.to),[[2]]);
}
for(const killed of [0,2]){
 const game=play(cfgFor([7,20,20,20,20,31,31,28],3),d=>d.kind==='target'&&d.seat===7?[killed]:writChoice(d));
 assert.equal(game.players[killed].alive,false);
 assert.equal(game.choices.filter(d=>d.kind==='decision').length,0);
}
const replay=gSnapshot(writ,46,profile),history=[];
let current,prompt;
for(let i=0;i<250;i++){
 current=gTrace(replay,history,'director');prompt=current.next;
 if(!prompt||prompt.kind==='decision')break;
 const pre=writChoice(prompt)||(['captain','activate'].includes(prompt.kind)?[0]:prompt.defaults);
 history.push({id:prompt.id,answer:pre.map(String),manual:true});
}
assert.equal(prompt.title,'Enforce the warrant?');
for(const response of ['0','1']){
 const run=gTrace(replay,history.concat([{id:prompt.id,answer:[response],manual:true}]));
 assert.deepEqual(gCompact(run.choices).slice(0,history.length),history);
 assert.equal(run.game.players[2].alive,response==='1');
}
console.log('Writ Bearer · strike vs pardon, timeout, prior deaths, director rewind passed');
const jseat=cfgFor([22,20,20,20,45,42,31,31],3);
function jury(count,second=1,active=true){
 return play(jseat,d=>{
  if(!active&&d.kind==='activate'&&d.seat===0)return [1];
  if(d.kind==='team')return options(d,[0,1,2,3,4,6,7,5]);
  if(d.kind==='ballot')return [0];
  if(d.kind==='decision')return [1];
  if(['tip','nominate','trial'].includes(d.kind))return [0];
  if(d.kind==='target'&&d.seat!==0)return [d.seat===4?1:second];
  if(d.kind==='vote')return d.seat<count?[1]:[];
 });
}
for(const count of [4,5]){
 const game=jury(count);
 assert.equal(game.measures.bookCases,1);
 assert.equal(game.measures.tipOnly,1);
 assert.equal(game.measures.multi,0);
 assert.equal(game.players[1].alive,count===4);
 assert.deepEqual(messages(game,/witness confirmed/).map(e=>e.to),[[4]]);
 assert(!messages(game,/Vote to sentence/).some(e=>e.to==='table'));
 assert.equal(messages(game,/5 required/).length,1);
}
assert.equal(jury(5,2).measures.multi,1);
assert.equal(jury(5,1,false).measures.trials,0);
console.log('Bookmaker and Judge · no-evidence, anonymous credible tip, nominations, private votes, 4 vs 5 of 8 passed');
const tell=message=>step('notify',{message,audience:'holder'});
const decision=(policy,fn,props={},surplus=[])=>{
 const vote=step('decision',{rule:policy,audience:'living',yes:[tell('The motion passes')],no:[tell('Motion defeated')],...props});
 const powers=withPowers(22,wantPower(1,[vote,...surplus]));
 return play(seats,d=>d.kind==='decision'?fn(d.seat):undefined,{roles:powers});
};
for(const [policy,count,pass,opts] of [['majority',5,true],['majority',4,false],['any',1,true],['all',7,false],['all',8,true],['threshold',7,true,{threshold:7}],['threshold',6,false,{threshold:7}],['majority',4,true,{tie:'pass'}]]){
 const game=decision(policy,n=>[n<count?0:1],opts);
 assert.equal(messages(game,/The motion passes/).length,+pass);
 assert.equal(messages(game,/Motion defeated/).length,+!pass);
}
for(const timeout of ['skip','yes','no']){
 const game=decision('majority',n=>[],{timeout});
 assert.equal(messages(game,/The motion passes/).length,+(timeout==='yes'));
 assert.equal(messages(game,/Motion defeated/).length,+(timeout==='no'));
}
const individual=decision('each',n=>[n%2],{yes:[step('notify',{set:'respondent',message:'You accepted'})],no:[step('notify',{set:'respondent',message:'You refused'})]});
assert.deepEqual(messages(individual,/You accepted/).map(e=>e.to),[[0],[2],[4],[6]]);
assert.deepEqual(messages(individual,/You refused/).map(e=>e.to),[[1],[3],[5],[7]]);
const missing=decision('all',n=>[0],{audience:'role',role:'missing',missing:'skip'},[tell('Skipped missing group')]);
assert.equal(messages(missing,/Skipped missing/).length,1);
console.log('Group decisions · majority, unanimity, threshold, any, individual responses, ties, timeouts and absent role passed');
const readCondition=source=>step('condition',{value:'observed',source,yes:[tell(source+' true')],no:[tell(source+' false')]});
const intel=wantPower(2,[
 step('observe',{what:'activity_by_side',scope:'all',save:'observed',when:'reveal'}),
 step('report',{value:'observed',audience:'holder',truth:'accurate'}),
 step('report',{value:'observed',audience:'table',truth:'altered'}),
 readCondition('actual'),readCondition('public'),readCondition('owner')
]);
const noOthers=cfgFor([55,20,20,20,20,31,31,31],3);
const views=play(noOthers,null,{roles:withPowers(55,intel)});
assert.deepEqual(messages(views,/Good (Yes|No) · Evil/).map(e=>e.to),[[0],'table']);
assert.equal(messages(views,/actual false/).length,1);
assert.equal(messages(views,/public true/).length,1);
assert.equal(messages(views,/owner true/).length,1);
const observed=step('observe',{scope:'all',when:'reveal'});
const item=bits=>step('report',{evidence:'positive_result',...bits});
const evidenceSeat=cfgFor([22,20,20,55,45,31,31,31],3);
function submit(...steps){
 return play(evidenceSeat,d=>{
  if(d.kind==='transfer')return [1];
  if(d.kind==='target'&&d.title==='Transfer evidence')return [2];
  if(d.kind==='tip')return [d.seat===2?0:1];
  if(d.kind==='ballot')return [0];
  if(d.kind==='activate'&&d.seat===4)return [1];
 },{roles:withPowers(22,wantPower(3,[observed,...steps]))});
}
const transfers=submit(item({transfer:'any',evidenceDelay:1,evidenceLife:2}),item({evidenceLife:1}));
assert.deepEqual(transfers.choices.filter(d=>d.kind==='tip').map(d=>[d.seat,d.round]),[[0,1],[2,2]]);
assert.deepEqual(messages(transfers,/Evidence received from round 1/).map(e=>e.to),[[2]]);
assert.deepEqual(messages(transfers,/witness confirmed illegal activity in round 1/).map(e=>e.to),[[4]]);
const unreliable=submit(item({truth:'possibly_inverted'}));
assert(!unreliable.choices.some(d=>d.kind==='tip'));
const delayed=submit(item({when:'round',round:2}));
assert.deepEqual(delayed.choices.filter(d=>d.kind==='tip').map(d=>[d.title,d.round]),[['Submit evidence from round 1?',2]]);
console.log('Double Agent, observation vs public belief, separate proof, expiry, transfer, delayed source and unreliable reports passed');
const retry=structuredClone(roles);
retry[7].definition.powers[1].steps[0].missing='retarget';
const newTarget=play(cfgFor([7,20,20,20,20,31,31,28],3),d=>{
 if(d.kind==='target'&&d.seat===7)return [2];
 if(d.kind==='target'&&d.seat===0&&d.round===2)return [3];
 if(d.kind==='decision')return [0];
 return writChoice(d);
},{roles:retry});
assert.equal(newTarget.players[2].alive,false);
assert.equal(newTarget.players[3].alive,false);
assert.equal(newTarget.choices.filter(d=>d.kind==='decision').length,1);
const finalDelivery=wantPower(9,[step('observe',{scope:'all',when:'reveal'}),step('report',{when:'round',round:5,endgame:'resolve'})]);
const resolveEarly=play(seats,d=>d.kind==='ballot'?[0]:undefined,{roles:withPowers(22,finalDelivery)});
assert.deepEqual(read(resolveEarly).map(e=>e.phase),['Final']);
const privateResponse=decision('each',n=>[n%2]);
for(const choice of privateResponse.choices.filter(d=>d.kind==='decision'&&d.seat!==0))assert.equal(choice.branch,'');
assert.deepEqual(privateResponse.branches.filter(x=>x.key.includes('Accept')&&x.type==='offered').length,8);
console.log('Target replacement, early final delivery, private branch prompts and decision metrics passed');
const blindQuestion=wantPower(13,[step('decision',{audience:'living',yes:[tell('Decision received')],prompt:'Will you cooperate?'})]);
const privateAsk=asker=>{
 const game=cfgFor([20,20,20,20,20,31,31,31],3);
 game.seats[asker].r=22;
 const book=withPowers(22,blindQuestion);
 book[22].definition.powers[0].id='hidden-owner-'+asker;
 const trial=play(game,null,{roles:book,seed:game.seed,strategy:{...profile,preset:'random'}});
 return trial.choices.find(d=>d.seat===0&&d.kind==='decision');
};
assert.deepEqual(privateAsk(1),privateAsk(3));
console.log('Anonymous decision · swapping a hidden owner and power ID preserves the recipient’s options and strategy.');
