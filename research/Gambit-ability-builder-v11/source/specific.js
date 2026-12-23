// Preview the same signal text the simulator delivers to the selected seats.
function gSignalText(s){
 return ({
   tracked:'You’ve been tracked.',trust_note:'Someone on this mission trusts you.',warrant_warning:'A warrant bears your name.',
   death_bell:'A low bell sounds.',suspected_by_fallen_player:'A fallen player suspected you.',charmed:'You’ve been charmed.',
   survived:'You survived an attempted strike.'
 })[s.value]||s.message;
}
// One activation can hold several observations. The engine evaluates actual
// conditions against the saved event, and perceived conditions against only
// the information delivered to the named recipient.
function runSpecific(s,c){
 const {P,A,m,hist,round,owner:i,power,role,vars:v,ids,victims,roles:book,rnd,pick,adjust,list,tell,ask,witness,fire,verbose}=c;
 const p=P[i],tag=(c.key??(i+'-'+role+'-'+power.id))+'-'+s.op+'-'+(s.value||s.what||'');
 const js=ids.filter(j=>P[j]), who=js[0], active=j=>m?.active?.has(j);
 const subject=j=>P[j]?.name||'Player';
 const all=P.map(q=>q.i);
 const live=j=>P[j]?.alive;
 const random=(choices,k)=>pick(choices,tag+k);
 const matchingRole=(q,query)=>[q.r,q.office,q.extra].find(r=>r!=null&&r!==c.muted&&book[r]?.definition?.powers.some(a=>a.steps.some(query)));
 const to=()=>{
   const audience=[...new Set(c.recipients(s))].filter(j=>P[j]);
   if(audience.length)return audience;
   if(s.missing==='heir'&&live(p.flags.heir))return [p.flags.heir];
   if(s.missing==='retarget')return c.pickReplacement();
   return [];
 };
 const cap=side=>side==='good'?'Good':'Evil';
 const source=s.anonymous===false?p.name+' · ':'';
 const cue=({vibrate_or_beep_and_message:'Buzz or beep · ',glow_and_message:'Glow · ',bell:'Bell · ',pulse:'Pulse · ',knock:'Knock · '})[s.channel]||'';
 if(s.op==='mask'){
   if(s.value==='hide')p.flags.hidden=true;
   else if(s.value==='candidate')p.flags.seerDecoy=true;
   else if(m){
     const set=s.value==='protect'?(m.protectedReports??=new Set()):(m.invert??=new Set());
     for(const j of js)set.add(j);
   }
   return true;
 }
 if(s.op==='mark'){
   if(!js.length)return false;
   if(s.value==='warrant')p.flags.warrant=who;
   if(s.value==='heir'){
     p.flags.heir=who;
     p.flags.sealed={yes:!!m?.original?.length,round,team:m?.team?.slice()||[]};
   }
   if(s.value==='charm')for(const j of js){p.charm.add(j);P[j].flags.charmed=true}
   return true;
 }
 if(s.op==='pair'){
   if(!js.length)return false;
   const other=random(all.filter(j=>j!==i&&P[j].side!==P[who].side),'pair');
   if(other==null)return false;
   v[s.save]=[who,other];
   if(c.observers)(v.$pairs??=new Set()).add(v[s.save]);
   if(verbose)tell('director','Tracking pair · '+list(v[s.save])+'.');
   return true;
 }
 if(s.op==='bet'){
   const n=s.count;
   const answer=ask(i,'Predict the number of original Fail cards',['Exactly '+n,'Any other number'],Number(rnd(tag+'bet')>.5));
   if(answer<0)return false;
   v.$bet={count:n,exact:answer===0};
   return true;
 }
 if(s.op==='notify'){
   let recipients=to();
   if(!recipients.length)return c.fallback();
   const signal=s.value;
   if(signal==='death_bell'&&m){
     if(m.bell)return true;
     m.bell=true;
   }
   const note=gSignalText(s);
   if(signal==='warrant_warning'){
     recipients=recipients.filter(j=>P[j].flags.warned!==round);
     for(const j of recipients){P[j].flags.warned=round;P[j].warned=true}
   }
   if(verbose&&recipients.length)tell(s.audience==='table'?'table':recipients,source+cue+note);
   if(recipients.length)c.onDeal?.({owner:i,role,power,what:'signal',scope:[],recipients,message:source+cue+note,step:s});
   // The bell can be forged. A real elimination supplies its own evidence.
   if(signal==='death_bell')return true;
   if(signal==='tracked'&&s.channel==='vibrate_or_beep_and_message'&&v.$pairs?.has(v[s.set])&&
      recipients.length===2&&recipients.every(x=>v[s.set].includes(x)))c.hearPair(recipients);
   if(s.audience==='table'&&m&&s.evidence==='public'&&power.illegal)m.publicClue=true;
   for(const j of recipients){
     if(c.observers&&live(j))c.observers[j].signal(signal,m?.team||[]);
     if(!c.observers&&signal==='trust_note')for(const k of m?.team||[])adjust(j,k,-.62/Math.max(1,m.team.length-1));
     if(signal==='suspected_by_fallen_player')for(const k of victims)adjust(j,k,.65);
     if(signal==='survived')P[j].scrutiny=1;
     // A signed or forged mission signal attests only to its own delivery.
     if(s.evidence==='recipient'&&(power.illegal||signal==='survived'))witness(j,'Received a mission signal.',s);
   }
   return true;
 }
 if(s.op==='observe'){
   const what=s.what, type=s.aggregate, key=s.save;
   let yes=false,notes=[],verified=false,origin=round,details={},scope=js;
   if(!m&&V2Catalog.fact(what,'m'))return c.fallback();
   const others=A.filter(j=>j!==i&&live(j));
   const truth=(positive,negative)=>{notes=[negative,positive]};
   switch(what){
    case 'mixed': {
      // Use the original deal stream, including the final two-name shuffle.
      const sample=(pool,key)=>c.stage==='deal'?pool[c.die(pool.length)]:random(pool,key);
      const good=sample(others.filter(j=>P[j].side==='good'),'good'),bad=sample(others.filter(j=>P[j].side==='evil'),'evil');
      if(good==null||bad==null)return false;
      scope=[good,bad];if(c.stage==='deal'?!c.die(2):rnd(tag+'order')<.5)scope.reverse();
      yes=true;truth('One is Good and one is Evil.','The pair shares a side.');
      break;
    }
    case 'leader_name':{
      const j=P.find(q=>q.side===p.side&&q.leader)?.i;
      if(j==null||j===i)return false;
      scope=[j];yes=true;
      truth(subject(j)+' leads '+cap(p.side)+'.',subject(j)+' does not lead '+cap(p.side)+'.');
      break;
    }
    case 'visible_evil':
      scope=others.filter(j=>P[j].side==='evil'&&!P[j].flags.hidden);
      yes=!!scope.length;
      truth('You see '+list(scope)+' as Evil.','No Evil players are visible.');
      break;
    case 'seer_options': {
      const seesEvil=a=>a.op==='observe'&&a.what==='visible_evil';
      const seer=P.find(q=>q.i!==i&&matchingRole(q,seesEvil)!=null);
      if(!seer)return false;
      scope=[...new Set([seer.i,...others.filter(j=>P[j].flags.seerDecoy)])].sort((a,b)=>subject(a).localeCompare(subject(b)));
      if(c.stage==='deal'&&scope.length>1)c.die(2);
      const title=book[matchingRole(seer,seesEvil)].name;
      yes=true;
      truth(scope.length>1?'Possible '+title+' players · '+list(scope)+'.':subject(seer.i)+' is the '+title+'.','No candidate appeared.');
      break;
    }
    case 'side':case 'same':{
      if(!js.length)return false;
      const apparent=js.map(j=>{
        if(j!==i)fire('first_direct_scan',[j]);
        const invert=m.invert?.has(j),sealed=m.protectedReports?.has(i);
        if(invert&&sealed)(m.blockedDistortion??=new Set()).add(i);
        return (P[j].side==='evil')!==!!(invert&&!sealed);
      });
      details.actual=what==='same'?js.every(j=>P[j].side===P[who].side):P[who].side==='evil';
      yes=what==='side'?apparent[0]:apparent.every(x=>x===apparent[0]);
      if(what==='side')truth(subject(who)+' reads as Evil.',subject(who)+' reads as Good.');
      else truth(list(js)+' appear on the same side.',list(js)+' appear on opposing sides.');
      break;
    }
    case 'action':{
      if(s.scope==='team')scope=m.team.filter(j=>j!==i);
      else if(s.scope==='opposing')scope=others.filter(j=>P[j].side!==p.side);
      else if(s.scope==='all')scope=others;
      else if(s.scope==='good'||s.scope==='evil')scope=others.filter(j=>P[j].side===s.scope);
      if(!scope.length&&s.scope==='targets')return c.fallback();
      const used=scope.filter(active);
      details.watch=s.scope;
      details.sideRestricted=['opposing','good','evil'].includes(s.scope);
      yes=verified=used.length>0;
      if(type==='categories'){
        const kinds=[...new Set(used.flatMap(j=>[...(m.categories?.get(j)||[])]))].sort();
        truth('Power categories · '+(kinds.join(', ')||'Unknown')+'.','No voluntary powers.');
      }else if(type==='count'){
        truth('Voluntary power users · '+(used.length||1)+' of '+scope.length+'.','Voluntary power users · 0 of '+scope.length+'.');
      }else {
        const group=details.sideRestricted?'the '+cap(s.scope==='opposing'?(p.side==='good'?'evil':'good'):s.scope)+' team':s.scope==='team'?'the mission team':'the watched group';
        truth('Yes · Someone in '+group+' chose a power.','No · Nobody in '+group+' chose a power.');
      }
      break;
    }
    case 'activity_by_side':{
      scope=others;
      details.sides=['good','evil'].map(side=>others.some(j=>P[j].side===side&&active(j)));
      yes=verified=details.sides.some(Boolean);break;
    }
    case 'shield':
      yes=verified=js.some(j=>m.shields?.has(j));
      truth('At least one watched player received a shield.','No watched player received a shield.');break;
    case 'attempt':
      yes=verified=power.event==='first_direct_scan';
      truth('Someone inspected you.','You were not inspected.');break;
    case 'leader':
      scope=m.team.filter(j=>j!==i);yes=m.team.some(j=>P[j].leader);
      truth('At least one leader was on the mission.','Neither leader was on the mission.');break;
    case 'investigated':
      yes=js.some(j=>m.reports?.has(j));verified=js.some(j=>m.activeReports?.has(j));
      truth(list(js)+' received an investigation result.','No investigation result reached '+list(js)+'.');break;
    case 'tamper':
      yes=verified=js.some(j=>m.blockedDistortion?.has(j));
      truth('A disguise was blocked. Your true result stands.','No one changed your investigation result.');break;
    case 'tip':
      yes=js.some(j=>m.tips?.has(j));
      truth(list(js)+' submitted a verified tip.',list(js)+' submitted no verified tip.');break;
    case 'shared_evil':case 'repeat_fail':{
      if(!hist.length)return false;
      const first=hist[0],second=hist[1]||m;
      scope=first.team.filter(j=>second.team.includes(j));
      if(what==='shared_evil'){
        yes=scope.some(j=>P[j].side==='evil');
        truth('At least one Evil player served on both missions.','No Evil player served on both missions.');
      }else{
        yes=verified=first.recorded.some(j=>second.recorded.includes(j));
        truth('Someone recorded Fail on both missions.','No one recorded Fail on both missions.');
      }
      break;
    }
    case 'evil_approval':
      yes=!!(p.flags.evilApproves||m?.evilApproves);
      truth('An Evil player approved the rejected captain.','No Evil player approved the rejected captain.');break;
    case 'tally':{
      const h=hist[ids[0]];
      if(!h)return false;
      scope=h.team;yes=h.original.length!==h.fails;
      truth('The original Fail count differs from the published tally in round '+h.round+'.','The original Fail count matches the tally in round '+h.round+'.');break;
    }
    case 'fail':
      yes=verified=js.some(j=>m.original.includes(j)||m.bonusBy.has(j));
      truth('A watched player submitted or added a Fail.','No watched player submitted or added a Fail.');break;
    case 'record':{
      scope=js.length?js:victims;
      yes=hist.some(h=>h.recorded.some(j=>scope.includes(j)))||!!m?.recorded?.some(j=>scope.includes(j));
      truth((js.length?list(js):'At least one victim')+' had a recorded Fail.',js.length?list(js)+' had no recorded Fail.':'No victim had a recorded Fail.');break;
    }
    case 'unused':
      yes=victims.some(j=>P[j].flags.ownsAction);
      truth('A victim had an unused voluntary power.','No victim had an unused voluntary power.');break;
    case 'sealed':{
      const clue=p.flags.sealed;
      if(!clue)return false;
      yes=clue.yes;scope=clue.team;origin=clue.round;
      truth('Someone submitted Fail.','No one submitted Fail.');break;
    }
    case 'inherited':{
      const seat=random(victims.filter(j=>P[j].side==='good'&&P[j].lastClue),'inherit');
      if(seat==null)return false;
      const clue=P[seat].lastClue;
      // Inherit the delivered text, never the deceased player's private deductions.
      details.projection=clue.projection;yes=clue.yes;origin=clue.round;truth(clue.text,clue.text);break;
    }
    case 'cardsharp':{
      if(!m.original.some(j=>j!==i))return false;
      const kinds=[...new Set(m.targets.filter(x=>x.to===i&&P[x.by].side==='good').map(x=>x.category))].sort();
      yes=kinds.length>0;verified=true;
      truth('Good actions targeting you · '+kinds.join(', ')+'.','No Good power targeted you.');break;
    }
    case 'wager':{
      if(!v.$bet||v.$bet.exact!==(m.original.length===v.$bet.count))return false;
      scope=m.team.filter(j=>j!==i);
      const count=scope.filter(active).length;
      yes=count>0;
      verified=yes||(v.$bet.exact?v.$bet.count>0:v.$bet.count===0);
      truth('Correct prediction · '+(count>=2?'two or more':'one')+' active mission members.','Correct prediction · No active mission members.');
      break;
    }
    default:return false;
   }
   // A repeated observation replaces all earlier recipient views of that name.
   // A private delivery cannot accidentally satisfy a stale public condition.
   for(const name of Object.keys(v))if(name.startsWith(key+'@'))delete v[name];
   v[key]=details.actual??yes;
   v['$'+key]={yes,verified,scope,origin,notes,what,details};
   v.$observedRound=origin;
   return true;
 }
 if(s.op!=='report')return false;
 const rec=v['$'+s.value];
 if(!rec&&typeof v[s.value]!=='boolean')return c.fallback();
 const {scope,what,origin,verified,notes,details}=rec||{scope:[],what:'decision',origin:round,verified:false,notes:['No.','Yes.'],details:{}};
 const recipients=to();if(!recipients.length)return c.fallback();
 const misleading=['possibly_inverted','altered','decoy'].includes(s.truth);
 const flip=s.truth==='possibly_inverted'?rnd(tag+'flip')<s.chance/100:s.truth==='altered'||s.truth==='decoy';
 let received=!!(s.truth==='accurate'?v[s.value]:rec?.yes??v[s.value])!==flip;
 let message=notes[Number(received)],deliveredSides;
 if(what==='activity_by_side'){
   const signals=details.sides.slice();
   if(flip){const x=Number(rnd(tag+'shield')>.5);signals[x]=!signals[x]}
   deliveredSides=signals;received=signals.some(Boolean);
   message='Good '+(signals[0]?'Yes':'No')+' · Evil '+(signals[1]?'Yes':'No')+'.';
 }
 if(what==='mixed')message=scope.map(subject).join(', ')+' · '+message;
 if(misleading&&s.truth==='possibly_inverted')message='Unverified · '+message;
 if(origin&&origin!==round)message='Round '+origin+' · '+message;
 if(s.audience==='table')v[s.value+'@table']=received;
 if(verbose)tell(s.audience==='table'?'table':recipients,source+cue+message);
 if(c.onDeal){
   const hidden=what==='visible_evil'?P.filter(q=>q.i!==i&&q.side==='evil'&&q.flags.hidden).map(q=>q.i):[];
   const decoys=what==='seer_options'?scope.filter(k=>P[k].flags.seerDecoy):[];
   c.onDeal({owner:i,role,power,what,scope,hidden,decoys,recipients,message:source+cue+message,step:s,received});
 }
 for(const j of recipients){
   const q=P[j];
   v[s.value+'@'+j]=received;
   if(m){
     (m.reports??=new Set()).add(j);
     if(power.illegal&&power.category==='investigation'&&what!=='inherited'&&v.$started===round&&origin===round&&m.active.has(i))(m.activeReports??=new Set()).add(j);
   }
   // Build the recipient's view from the delivered answer. Keep anonymous
   // target sets and the identities behind aggregate activity out of it.
   let projection;
   if(c.observers&&live(j)){
     const self=j===i, weight=s.truth==='possibly_inverted'?.5:1;
     const observer=c.observers[j];
     if(what==='action'&&details.sideRestricted){
       const watched=details.watch==='opposing'?(p.side==='evil'?'good':'evil'):details.watch;
       if(self&&watched!==q.side)observer.report('opposition',received,[]);
     }else if(what==='activity_by_side'){
       observer.report('opposition',deliveredSides[q.side==='good'?1:0],[]);
     }else if(what==='visible_evil'||what==='leader_name'){
       if(received)for(const x of scope){
         const bad=what==='visible_evil'||p.side==='evil';
         if(what==='leader_name'&&p.side===q.side)q.protectedLeader=x;
         if(what==='leader_name'&&p.side!==q.side)q.leaderGuess[x]=6;
         if(!q.certain[x]){q.suspicion[x]=(bad?6:-6)*weight;q.certain[x]=weight===1}
       }
     }else{
       // Public references can travel with an inherited report. Unnamed
       // watched groups stay with their chooser even if the text is passed on.
       const named=['mixed','side','same','investigated','tip','tally','record'].includes(what)||what==='seer_options'&&received;
       const publicTeam=['leader','shared_evil','repeat_fail'].includes(what);
       if(what==='inherited')projection=details.projection;
       else if(named||publicTeam)projection={what,yes:received,scope,weight};
       if(projection)observer.report(projection.what,projection.yes,projection.scope,projection.weight);
       else if(self&&['fail','action','wager','shield','attempt'].includes(what))observer.report(what,received,scope,weight);
     }
   }
   if(q.side==='good'&&what!=='inherited'&&what!=='decision'&&what!=='attempt')q.lastClue={yes:received,round:origin,text:message,projection};
   if(!c.observers){
   if((what==='mixed'||what==='seer_options')&&received&&scope.length===2)q.partner=scope;
   if(what==='leader_name'&&received){q.protectedLeader=scope[0];adjust(j,scope[0],p.side==='good'?-6:6);q.certain[scope[0]]=true}
   if(what==='visible_evil'&&received)for(const k of scope){adjust(j,k,6);q.certain[k]=true}
   if(what==='side')adjust(j,scope[0],received?4.6:-4.6);
   if(what==='same')for(const x of scope){
     const other=scope.find(k=>k!==x);adjust(j,x,(received?1:-1)*(q.suspicion[other]||0)*.45);
   }
   if(what==='leader'&&!q.leader)for(const x of scope)q.leaderGuess[x]+=received?1.25/Math.max(1,scope.length):-3;
   if((what==='action'&&!details.sideRestricted&&j===i)||what==='wager'||what==='shared_evil'||what==='sealed'){
     const factor=received?.36:0;
     for(const x of scope)adjust(j,x,factor/Math.max(scope.length,1));
   }
   if(what==='activity_by_side'&&received)q.scrutiny=1;
   if(what==='shield'||what==='investigated')for(const x of scope)q.leaderGuess[x]+=received?.4:-.08;
   }
   // The witness obtains only proofs that follow from the unaltered report.
   if(!misleading&&verified&&s.evidence!=='none'){
     if(s.evidence==='confirmed_active_investigation'&&what!=='investigated')continue;
     if(s.evidence==='confirmed_fail'&&!['cardsharp','record','repeat_fail','fail','sealed'].includes(what))continue;
     v.$observedRound=origin;
     if(s.evidence==='public'){if(m)m.publicClue=true}
     else if(s.evidence==='positive_result'&&!received)continue;
     else witness(j,'Confirmed mission activity in round '+origin+'.',s);
   }
 }
 return true;
}
