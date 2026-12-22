// Optional table rules. Always use the deal's existing seats and its own decision
// stream. No mutable state crosses a replay, a seed or a counterfactual run.
function gMarshalSeat(cfg,book){
 if(!['public','hidden'].includes(cfg.rules?.marshal))return -1;
 const eligible=i=>{
   const p=cfg.seats[i];
   return p.side==='good'&&book[p.r]?.id!=='renegade'&&cfg.leaders.good!==p.r;
 };
 const seats=cfg.seats.map((_,i)=>i).filter(eligible);
 return seats.find(i=>book[cfg.seats[i].r]?.id==='vigilante')??seats[0]??-1;
}

// Choose truthful ability facts by partitioning the roster, never the hidden
// leader assignment. Even the pair of statements must fit both a Good and an
// Evil character of different identities. Universal statements are safe fillers.
function gSalemFacts(cfg,book) {
 const cards=cfg.seats.map(seat=>[seat.r,seat.office,seat.extra]
   .flatMap(id=>book[id]?.definition?.powers||[]));
 const facts=[
   [a=>a.kind==='action','I have a voluntary action.','I have no voluntary action.'],
   [a=>a.event==='mission_commit','I have a power at mission commitment.','I have no power at mission commitment.'],
   [a=>a.category==='attack','I have an attack power.','I have no attack power.'],
   [a=>a.seat==='on','One of my powers requires a crew seat.','None of my powers requires a crew seat.'],
   [a=>a.category==='protection','I can provide protection.','I have no protection power.'],
   [a=>a.limit.uses==='each_event','I have a repeatable power.','I have no recurring power.'],
   [a=>a.limit.uses===1,'I have a single-use power.','I have no single-use power.'],
   [a=>a.steps.some(s=>s.op==='choose'),'I have a target choice.','I have no target choice.'],
   [a=>a.event==='trial_vote'||a.event==='trial_open','I can affect a trial with a power.','I have no trial power.'],
   [()=>true,'I have at least one power.','I have no powers.']
 ];
 const info=cards.map(()=>[]);
 function ambiguous(group){
   return group.some(i=>group.some(j=>cfg.seats[i].side!==cfg.seats[j].side&&cfg.seats[i].r!==cfg.seats[j].r));
 }
 let groups=[cards.map((_,i)=>i)];
 const remaining=[];
 for(const [fn,yes,no] of facts){
   const flags=cards.map(ps=>ps.some(fn));
   const split=groups.flatMap(g=>[g.filter(i=>flags[i]),g.filter(i=>!flags[i])]).filter(a=>a.length);
   if(!split.every(ambiguous))continue;
   if(!flags.some(Boolean)||flags.every(Boolean)){remaining.push(flags[0]?yes:no);continue}
   groups=split;
   info.forEach((row,i)=>row.push(flags[i]?yes:no));
   if(info[0].length===2)break;
 }
 remaining.push('I began with a vote in captain elections.','I began with a vote in trials.');
 return info.map(row=>row.concat(remaining).slice(0,2));
}

function gExperiments(env){
 const {cfg,book,P,all,marshal,measures,hist,powers,names,ask,select,run,rnd,think,threat,adjust,
   note,show,alive,canContinue,verbose,muted,canJoin}=env;
 const rules=cfg.rules, joint=!!(rules.orders||rules.termLimits||['joint','deputy'].includes(rules.usurper));
 const inc=k=>{measures[k]=(measures[k]||0)+1};
 const good=all.filter(i=>P[i].side==='good'), seatId=i=>book[P[i].r]?.id;
 const investigator=good.find(i=>seatId(i)==='lamplighter')??good.find(i=>seatId(i)==='seer')??good[0];
 const guard=good.find(i=>['guardian','watch-captain'].includes(seatId(i)))??good.find(i=>i!==investigator)??good[0];
 const healer=good.find(i=>i!==guard&&i!==investigator)??good.find(i=>i!==guard)??good[0];
 let oldCaptain=-1, oldDeputy=-1, pendingVote=false, guardLast=-1, resting=false, nextSpeaker=0;
 let rescueUsed=false, healStrikeUsed=false, nominationUsed=false;
 const scanned=new Set();
 const scanPower={
   id:'recurring-scan',label:'Apparent side',kind:'action',event:'mission_commit',
   seat:'any',unlock:null,requires:[],limit:{uses:'each_event',skipRounds:0,sharedPool:null},
   category:'investigation',illegal:true,ballot:'unchanged',from:1,through:10,
   steps:[
     {op:'choose',pool:'other_living',count:1,min:0,save:'targets',missing:'expire'},
     {op:'observe',what:'side',scope:'targets',set:'targets',aggregate:'any',save:'found',when:'reveal'},
     {op:'report',value:'found',audience:'holder',anonymous:true,channel:'private_report',truth:'apparent',evidence:'none',when:'now'}
   ]
 };
 // A trial's thresholds depend on living seats, not on crew availability.
 // The pack and investigator still act from outside a crew.
 function setup(){
   if(rules.scan&&investigator!=null&&P[investigator].r!==muted){
     const i=investigator,role=P[i].r;
     if(['lamplighter','seer'].includes(seatId(i))){
       const j=powers.find(x=>x.owner===i&&x.role===role);
       if(j){j.power=scanPower;j.limit=Infinity;j.metric=scanPower.label}
     }else{
       powers.push({owner:i,role,power:scanPower,metric:scanPower.label,budget:{n:0,bonus:0,until:-1,shared:false},limit:Infinity,key:i+'/scan'});
     }
     note(i,'Investigator · You may check another player’s apparent side on each played mission.');
   }
   for(const j of powers){
     const id=j.power.id;
     if(id==='seize-the-mandate'){
       const event=rules.usurper==='deputy'?'deputy_elected':rules.usurper==='crew'?'crew_ratified':'captain_elected';
       j.power={...j.power,event,through:rules.rounds||5};
     }
     if((joint&&id==='countersign-the-crew')||(rules.hunt&&id==='call-the-circle'))
       j.power={...j.power,event:'disabled'};
   }
   if(marshal>=0){
     note(marshal,'Marshal · You may nominate a captain once after a mission.');
     if(rules.marshal==='public'){
       show(names[marshal]+' is the Good Marshal and cannot be the secret leader.');
       for(const p of P){p.certain[marshal]=true;p.suspicion[marshal]=-6;p.leaderGuess[marshal]=-6}
     }
   }
   if(rules.salem){
     const facts=gSalemFacts(cfg,book);
     for(const i of all){
       P[i].flags.facts=facts[i];
       note(i,'Private statements · '+facts[i].join(' '));
     }
   }
   if(rules.hunt){
     const pack=all.filter(i=>P[i].side==='evil');
     for(const i of pack){
       note(i,'Your pack · '+pack.map(x=>names[x]).sort().join(', ')+'. Choose one crew outsider together.');
       for(const x of pack){P[i].certain[x]=true;P[i].suspicion[x]=6}
     }
     if(rules.nightGuard)note(guard,'Night guard · Protect a different player each night.');
     if(rules.nightRescue||rules.healerStrike)note(healer,'Night healer · '+[rules.nightRescue?'One rescue':'',rules.healerStrike?'One strike':''].filter(Boolean).join(' and ')+'.');
   }
 }
 function recordTarget(j,x){
   if(j.power===scanPower){
     inc('scans');
     if(scanned.has(x))inc('repeatScans');
     scanned.add(x);
   }
 }
 function deputy(c,A,step){
   const pool=A.filter(x=>x!==c&&(!rules.termLimits||(x!==oldDeputy&&(A.length<=5||x!==oldCaptain))));
   if(!pool.length)return null;
   return select(c,null,'target','Nominate a deputy',pool,1,1,x=>-threat(P[c],x),'deputy'+step)[0]??null;
 }
 function election(c,d,step,approved){
   if(!step){inc('firstVotes');if(approved)inc('firstApprovals')}
   if(measures.failed>=2)inc('eligibleElections');
   if(pendingVote){inc('nextVotes');if(approved)inc('nextApprovals');pendingVote=false}
   if(!approved)inc('proposalLosses');
   else if(joint){oldCaptain=c;oldDeputy=d}
 }
 // Every crew faces the same test once the gate opens. Triggering a vote
 // only for the Usurper would publicly identify a secret character.
 function ratify(m,A,step){
   if(rules.usurper!=='crew'||measures.failed<2)return true;
   let yes=0,no=0;
   const crew=m.team.map(i=>names[i]).sort().join(', ');
   for(const i of A){
     const risk=m.team.reduce((sum,x)=>sum+(i===x?-1:threat(P[i],x)),0)/m.team.length;
     const chance=Math.max(.04,Math.min(.96,.62+.065*step-.12*risk));
     const vote=ask(i,null,'decision','Approve this crew · '+crew+'?', ['Approve','Reject','Abstain'],rnd('ratify/'+i+'/'+step)<chance?0:1,[chance,1-chance,0]);
     if(vote===0)yes++;else if(vote===1)no++;
   }
   inc('crewVotes');
   if(yes>no)inc('crewApprovals');
   show('Crew vote · '+yes+' Yes, '+no+' No, '+(A.length-yes-no)+' abstained. '+(yes>no?'Approved.':'Rejected.'));
   return yes>no;
 }
 function order(m,A,c,d){
   const draw=[0,1,2].map(i=>rnd('order/'+i)<.5?'Quiet':'Open');
   const discard=ask(c,null,'decision','Discard one order',draw,Math.max(0,draw.indexOf(P[c].side==='good'?'Quiet':'Open')));
   const hand=draw.filter((_,i)=>i!==(discard<0?0:discard));
   const chooseOrder=ask(d,null,'decision','Select the order',hand,Math.max(0,hand.indexOf(P[d].side==='good'?'Open':'Quiet')));
   const selected=hand[chooseOrder<0?0:chooseOrder];
   m.order={selected,d};
   inc(selected==='Open'?'openOrders':'quietOrders');
   show('Order · '+selected+'. '+(selected==='Open'?'Everyone':'The deputy')+' will learn how many players used a mission power.');
   function claim(i,choices){
     const count=choices.filter(x=>x==='Open').length;
     const options=Array.from({length:choices.length+1},(_,n)=>n+' Open, '+(choices.length-n)+' Quiet');
     options.push('Decline');
     const bluff=cfg.bluff!==false&&P[i].side==='evil'&&rnd('order-bluff/'+i)<.56;
     const answer=ask(i,null,'decision','Which orders did you see?',options,bluff?(count+1)%options.length:count);
     return {value:answer<0||answer===choices.length+1?null:answer,label:options[answer]||'Decline'};
   }
   // Do not broadcast either answer until both have committed.
   const captain=claim(c,draw), deputy=claim(d,hand);
   show('Order claims · '+names[c]+' says '+captain.label+' · '+names[d]+' says '+deputy.label+'.');
   const x=captain.value,y=deputy.value;
   if(x!=null&&y!=null&&(y>x||x-y>1)||y!=null&&(selected==='Open'?y===0:y===2)||x!=null&&(selected==='Open'?x===0:x===3)){
     inc('disputes');pendingVote=true;
     for(const i of A){adjust(i,c,.43);adjust(i,d,.43)}
   }
 }
 function reveal(m,A){
   if(m.order){
     const report='Voluntary mission powers · '+m.active.size+' distinct players.';
     if(m.order.selected==='Open')show(report);else note(m.order.d,report);
   }
   if(rules.usurper==='investigate'&&!m.pass&&measures.failed===1){
     const i=good.find(alive);
     if(i==null||A.length<2)return;
     const power={...scanPower,id:'first-failure-scan',label:'First failure investigation',illegal:false};
     const j={owner:i,role:P[i].r,power,key:i+'/first-failure-scan',vars:{$started:m.round}};
     note(i,'Good investigation · The first failed mission grants one private check.');
     run(j,power.steps);
     if(j.vars.targets?.length)inc('investigations');
   }
 }
 function disclosure(m,A){
   const paid=[];
   for(const i of A){
     if(P[i].flags.revealedSecret)continue;
     const facts=P[i].flags.facts;
     // Only public crew membership and the speaker's own clues affect this choice.
     const rate=m.team.includes(i)?.48:.035;
     const choice=ask(i,null,'decision','Expose one fact to avoid tonight’s shared strike?', ['Keep both private',...facts],rnd('salem/'+i)<rate?1+Number(rnd('salem-card/'+i)<.5):0);
     if(choice>0){
       P[i].flags.revealedSecret=true;
       P[i].flags.paidNight=m.round;
       paid.push(names[i]+' · '+facts[choice-1]);
       inc('nightDisclosures');
     }
   }
   if(paid.length)show('Disclosures · '+paid.sort().join(' '));
 }
 function mark(m,i,category,target){
   m.active.add(i);
   if(!m.categories.has(i))m.categories.set(i,new Set());
   m.categories.get(i).add(category);
   if(target!=null)m.targets.push({by:i,to:target,category});
 }
 function directHit(to,by,night=false){
   return {to,by,cause:'direct',shields:1,night,wound:{type:'persistent',treatment:'surgery',severity:1}};
 }
 function guardDuty(m,A){
   if(!rules.nightGuard||!alive(guard))return;
   const pool=A.filter(x=>x!==guard&&x!==guardLast&&env.targetable(guard,x));
   guardLast=-1;
   if(!pool.length)return;
   const next=select(guard,null,'target','Guard another player tonight',pool,1,1,x=>-threat(P[guard],x)+(m.team.includes(x)?.85:0),'watch')[0];
   if(next==null)return;
   guardLast=next;
   m.shields.set(next,(m.shields.get(next)||0)+1);
   inc('guards');mark(m,guard,'protection',next);
 }
 function packAttack(m,A,pending){
   const pack=A.filter(i=>P[i].side==='evil');
   if(!pack.length)return;
   if(resting){resting=false;inc('restNights');return}
   const speaker=pack.find(i=>i>=nextSpeaker)??pack[0];
   const outsiders=m.team.filter(x=>P[x].side!=='evil'&&env.targetable(speaker,x));
   if(!outsiders.length)return;
   const target=select(speaker,null,'target','Propose one outsider on the crew for the pack',outsiders,1,1,x=>think(speaker,x),'pack')[0];
   if(target==null)return;
   nextSpeaker=(speaker+1)%all.length;
   resting=!!rules.packRest;
   inc('hunts');
   let unanimous=true;
   for(const i of pack){
     const chance=.87+.07*Math.min(1,think(i,target));
     const vote=ask(i,null,'decision','Authorize the pack strike on '+names[target]+'?', ['Strike','Stand down'],rnd('pack-vote/'+i)<chance?0:1);
     if(vote!==0)unanimous=false;
     if(vote===0||i===speaker)mark(m,i,'attack',target);
   }
   if(!unanimous){inc('huntVetoes');return}
   pending.push(directHit(target,speaker,true));
   inc('authorizedHunts');
 }
 function afterLock(m,A,pending){
   if(rules.hunt){
     guardDuty(m,A);
     packAttack(m,A,pending);
     if(alive(healer)){
       const index=pending.findIndex(x=>x.night);
       if(index>=0&&rules.nightRescue&&!rescueUsed){
         const who=pending[index].to;
         const save=ask(healer,null,'decision','Tonight’s target is '+names[who]+'. Use your rescue?', ['Rescue','Save for later'],threat(P[healer],who)<.9?0:1);
         if(save===0){pending.splice(index,1);rescueUsed=true;mark(m,healer,'protection',who);inc('rescues')}
       }
       if(rules.healerStrike&&!healStrikeUsed){
         const options=A.filter(x=>x!==healer&&env.targetable(healer,x));
         if(options.length&&ask(healer,null,'activate','Use your independent strike?', ['Strike','Skip'],options.some(x=>think(healer,x)>1)?0:1)===0){
           const x=select(healer,null,'target','Choose your strike target',options,1,1,x=>think(healer,x),'healer')[0];
           if(x!=null){pending.push(directHit(x,healer));healStrikeUsed=true;mark(m,healer,'attack',x);inc('healerStrikes')}
         }
       }
     }
   }
   if(rules.salem)disclosure(m,A);
 }
 function nomination(A){
   if(marshal<0||nominationUsed||!alive(marshal)||!canContinue())return null;
   const pool=A.filter(i=>i!==marshal&&canJoin(i));
   if(!pool.length||ask(marshal,null,'activate','Use the Marshal’s nomination?', ['Nominate','Skip'],0)!==0)return null;
   const x=select(marshal,null,'target','Nominate the next captain',pool,1,1,k=>-threat(P[marshal],k),'marshal')[0];
   if(x==null)return null;
   nominationUsed=true;inc('marshalNominations');
   inc('marshalNominee'+x);
   if(P[x].side==='good')inc('marshalGoodNominations');
   show((rules.marshal==='public'?names[marshal]:'The Marshal')+' nominates '+names[x]+' for the next captain vote.');
   return x;
 }
 function daytime(A){
   if(!rules.dayVote||A.length<3)return null;
   const votes=new Map();
   for(const i of A){
     const x=select(i,null,'vote','Day vote · choose one suspect or abstain',A,1,0,j=>i===j?-12:think(i,j),'village')[0];
     if(x!=null)votes.set(x,(votes.get(x)||0)+1);
   }
   inc('dayVotes');
   const verdict=A.find(i=>(votes.get(i)||0)>A.length/2);
   if(verdict==null){show('Day vote · No majority.');return null}
   inc('dayVerdicts');
   show('Day vote · '+names[verdict]+' received '+votes.get(verdict)+' of '+A.length+' votes.');
   return {seat:verdict,count:votes.get(verdict),threshold:Math.floor(A.length/2)+1};
 }
 return {setup,recordTarget,deputy,election,ratify,order,reveal,afterLock,nomination,daytime,joint,inc};
}
